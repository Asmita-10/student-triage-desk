from app.database.connection import engine

try:
    connection = engine.connect()
    print("SUCCESS: Connected to MySQL database!")
    connection.close()

except Exception as error:
    print("ERROR: Could not connect to MySQL.")
    print(error)