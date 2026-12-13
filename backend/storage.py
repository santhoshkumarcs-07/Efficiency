"""SQLite locally; an official libSQL remote connection for stateless deployments.

No local replica or temporary file is treated as persistent serverless storage.
"""
from __future__ import annotations
import os
import sqlite3
import threading
import logging
from collections.abc import Mapping
from urllib.parse import urlsplit
_LIBSQL_LOCK=threading.RLock()

def log_failure(exc):
    message=str(exc)
    for key in ('TURSO_DATABASE_URL','TURSO_AUTH_TOKEN'):
        value=os.getenv(key)
        if value:message=message.replace(value,'[redacted]')
    logging.getLogger(__name__).error('Database driver failure (%s): %s',type(exc).__name__,message[:500])

class NamedRow(Mapping):
    def __init__(self, columns, values):
        self._columns=tuple(columns)
        self._values=tuple(values)
    def __getitem__(self,key):
        return self._values[key] if isinstance(key,(int,slice)) else self._values[self._columns.index(key)]
    def __iter__(self):return iter(self._columns)
    def __len__(self):return len(self._columns)

class Cursor:
    def __init__(self,cursor):self._cursor=cursor
    @property
    def lastrowid(self):return self._cursor.lastrowid
    @property
    def rowcount(self):return self._cursor.rowcount
    @property
    def description(self):return self._cursor.description
    def _row(self,value):
        return None if value is None else NamedRow([column[0] for column in self.description],value)
    def fetchone(self):return self._row(self._cursor.fetchone())
    def fetchall(self):return [self._row(row) for row in self._cursor.fetchall()]
    def __iter__(self):
        while True:
            row=self.fetchone()
            if row is None:break
            yield row

class LibSQLConnection:
    def __init__(self,connection,module):self._connection,self._module=connection,module;self._locked=True
    def _call(self,name,*args):
        try:return getattr(self._connection,name)(*args)
        except (self._module.Error, ValueError) as exc:
            log_failure(exc)
            kind=sqlite3.IntegrityError if any(term in str(exc).lower() for term in ["constraint","tenant mismatch"]) else sqlite3.OperationalError
            raise kind("Database integrity constraint failed" if kind is sqlite3.IntegrityError else "Database operation failed") from None
    def execute(self,sql,parameters=()):return Cursor(self._call("execute",sql,parameters))
    def executescript(self,sql):return self._call("executescript",sql)
    def commit(self):return self._call("commit")
    def rollback(self):return self._call("rollback")
    def close(self):
        if not self._locked:return
        try:return self._call("close")
        finally:
            self._locked=False
            _LIBSQL_LOCK.release()
    def __enter__(self):return self
    def __exit__(self,kind,value,trace):
        self.rollback() if kind else self.commit()
        return False

def connect(path,timeout=15):
    driver=os.getenv("JANASHARE_DATABASE_DRIVER","sqlite")
    if driver=="sqlite":
        if os.getenv("VERCEL")=="1":
            raise sqlite3.OperationalError("Vercel requires a durable remote database; local SQLite is disabled")
        connection=sqlite3.connect(path,timeout=timeout)
        connection.row_factory=sqlite3.Row
        return connection
    if driver not in {"libsql","libsql-local"}:
        raise sqlite3.OperationalError("Unsupported database driver")
    if driver=="libsql-local" and os.getenv("VERCEL")=="1":
        raise sqlite3.OperationalError("Local database testing is disabled on Vercel")
    try:
        import libsql
    except ImportError:
        raise sqlite3.OperationalError("The official libSQL driver must be installed") from None
    target=str(path)
    kwargs={}
    if driver=="libsql":
        target=os.getenv("TURSO_DATABASE_URL","")
        token=os.getenv("TURSO_AUTH_TOKEN","")
        try:parsed=urlsplit(target)
        except ValueError:raise sqlite3.OperationalError("Configure a valid remote libSQL database URL") from None
        if parsed.scheme not in {"libsql","https"} or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment or not token:
            raise sqlite3.OperationalError("Configure a remote libSQL database URL and authentication token")
        kwargs["auth_token"]=token
    _LIBSQL_LOCK.acquire()
    connection=None
    try:
        connection=LibSQLConnection(libsql.connect(database=target,**kwargs),libsql)
        # Hrana rejects local-only busy_timeout; remote locking is server-managed.
        if driver=="libsql-local":
            connection.execute(f"PRAGMA busy_timeout={int(timeout*1000)}")
        return connection
    except (libsql.Error,ValueError,sqlite3.Error) as exc:
        log_failure(exc)
        if connection is None:_LIBSQL_LOCK.release()
        else:
            try:connection.close()
            except sqlite3.Error:pass
        raise sqlite3.OperationalError("Database connection failed") from None
