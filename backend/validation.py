from fastapi import HTTPException


def check(condition, message, code=400):
    if not condition:
        raise HTTPException(code, message)
