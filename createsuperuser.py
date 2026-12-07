"""Script to create or promote a Superuser in Cypher (like Django's createsuperuser)."""

import argparse
import sys
from cypher.db.session import init_db, get_session_factory
from cypher.db.models import User
from cypher.core.security import hash_password

def create_superuser(email: str, password: str):
    init_db() # Ensure tables exist
    SessionFactory = get_session_factory()
    
    with SessionFactory() as db:
        normalized_email = email.strip().lower()
        user = db.query(User).filter(User.email == normalized_email).first()
        
        if user:
            print(f"User '{normalized_email}' already exists. Promoting to Superuser...")
            user.is_superuser = True
            user.hashed_password = hash_password(password)
            user.is_active = True
            db.commit()
            print(f"SUCCESS: User '{normalized_email}' promoted to SUPERUSER with updated password!")
        else:
            print(f"Creating new Superuser '{normalized_email}'...")
            new_user = User(
                email=normalized_email,
                hashed_password=hash_password(password),
                is_active=True,
                is_superuser=True
            )
            db.add(new_user)
            db.commit()
            db.refresh(new_user)
            print(f"SUCCESS: Superuser created successfully! (ID: {new_user.id}, Email: {new_user.email})")

if __name__ == "__main__":
    import getpass
    parser = argparse.ArgumentParser(description="Create a Cypher Superuser (like Django's createsuperuser)")
    parser.add_argument("--email", required=False, help="Superuser email")
    parser.add_argument("--password", required=False, help="Superuser password")
    args = parser.parse_args()

    email = args.email
    password = args.password

    if not email:
        email = input("Email address: ").strip()
    if not password:
        password = getpass.getpass("Password: ")
        password_confirm = getpass.getpass("Password (again): ")
        if password != password_confirm:
            print("ERROR: Passwords do not match!")
            sys.exit(1)

    if not email or not password:
        print("ERROR: Email and password are required.")
        sys.exit(1)

    create_superuser(email, password)
