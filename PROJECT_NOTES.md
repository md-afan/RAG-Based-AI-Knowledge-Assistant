# Seminar / Viva Notes

## Project abstract
This project develops a document-grounded question-answering application using Retrieval-Augmented Generation (RAG). It extracts text from PDF/TXT documents, splits the text into chunks, generates semantic embeddings, stores vectors in ChromaDB, retrieves relevant passages for a user question, and supplies those passages to a Large Language Model (Gemini) to generate a contextual answer. The system also displays retrieved source filenames and chunk identifiers.

## Core concepts
- **LLM:** A model that generates natural-language responses.
- **Embedding:** A dense numerical representation of text used for semantic comparison.
- **Vector database:** Stores vectors and metadata and supports nearest-neighbor search.
- **Chunking:** Splits long text into smaller overlapping sections.
- **Retrieval:** Finds the document passages most semantically related to a question.
- **Augmentation:** Adds retrieved passages to the model prompt.
- **Generation:** The LLM writes an answer grounded in the supplied context.

## RAG pipeline
Document -> Text extraction -> Chunking -> Embeddings -> ChromaDB
Question -> Query embedding -> Similarity search -> Retrieved context + question -> Gemini -> Answer + sources

## Evaluation ideas for seminar
Test 10–20 questions whose answers are present in uploaded documents and 5 questions whose answers are absent. Record:
- Whether the correct source chunk is retrieved
- Whether the answer is supported by the retrieved text
- Response time
- Whether the system correctly says “not found” for unsupported questions

Do not claim accuracy percentages unless you run and document a repeatable test.
