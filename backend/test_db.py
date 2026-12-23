
from database import engine

try:
    with engine.connect() as connection:
        result = connection.exec_driver_sql("SELECT current_database()")
        print("Connected successfully!")
        print("Database:", result.scalar())

except Exception as error:
    print("Connection failed:")
    print(error)
