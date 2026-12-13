"""Explicit operator initialization before deployment; no provider calls."""
from backend import main, platform_store

def main_command():
    with main.db():pass
    with platform_store.database():pass
    print('Citizen and platform schemas initialized. No provider requests were made.')

if __name__=='__main__':main_command()
