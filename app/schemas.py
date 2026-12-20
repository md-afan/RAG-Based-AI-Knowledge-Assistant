from pydantic import BaseModel, Field

class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    document_id: str | None = None

class AskResponse(BaseModel):
    answer: str
    sources: list[dict]
    mode: str
