from app.database.connection import Base, engine
from app.models import Student, Ticket

print("Creating database tables...")

Base.metadata.create_all(bind=engine)

print("SUCCESS: Database tables created!")
