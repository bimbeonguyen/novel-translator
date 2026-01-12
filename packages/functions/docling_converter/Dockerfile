FROM public.ecr.aws/lambda/python:3.11

# Install system dependencies for docling
RUN yum install -y \
    gcc \
    gcc-c++ \
    make \
    poppler-utils \
    && yum clean all

# Install uv for fast dependency management
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv

# Copy project files
WORKDIR ${LAMBDA_TASK_ROOT}
COPY pyproject.toml .
COPY src/ src/

# Install dependencies using uv
RUN uv pip install --system -e .

# Set the handler
CMD ["docling_converter.handler.handler"]
