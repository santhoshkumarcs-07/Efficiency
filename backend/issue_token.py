"""Operator-only credential provisioning. Never exposed as a web endpoint."""
import argparse
import base64
import hashlib
import hmac
import json
import os
import time
from backend import platform_store as store

def build_token(secret,organization_id,user_id,hours=1):
    if len(secret)<32 or not 0<hours<=8:
        raise ValueError('Use a server secret of at least 32 characters and an expiry of at most 8 hours')
    payload={'organization_id':organization_id,'user_id':user_id,'exp':time.time()+hours*3600}
    encoded=base64.urlsafe_b64encode(json.dumps(payload,separators=(',',':')).encode()).decode().rstrip('=')
    return encoded+'.'+hmac.new(secret.encode(),encoded.encode(),hashlib.sha256).hexdigest()

def main():
    parser=argparse.ArgumentParser(description='Issue an expiring workspace token from a trusted operator terminal.')
    parser.add_argument('--organization',default='org-community');parser.add_argument('--user',required=True);parser.add_argument('--hours',type=float,default=1);parser.add_argument('--provision-admin',action='store_true')
    args=parser.parse_args();secret=os.getenv('JANASHARE_AUTH_SECRET','')
    token=build_token(secret,args.organization,args.user,args.hours)
    with store.database() as connection:
        if not connection.execute('SELECT id FROM organizations WHERE id=?',(args.organization,)).fetchone():parser.error('Organization does not exist')
        if args.provision_admin:
            connection.execute('INSERT OR REPLACE INTO memberships VALUES (?,?,?)',(args.organization,args.user,'admin'))
        if not connection.execute('SELECT 1 FROM memberships WHERE organization_id=? AND user_id=?',(args.organization,args.user)).fetchone():parser.error('Provision this membership first, or explicitly use --provision-admin')
    print(token)

if __name__=='__main__':main()
