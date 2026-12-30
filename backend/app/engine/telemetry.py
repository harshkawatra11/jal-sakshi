"""Traces for forecast, plan, replan and simulate. Nothing leaves the service unless
OTEL_EXPORTER_OTLP_ENDPOINT is set."""
import os
from contextlib import contextmanager

from opentelemetry import trace

_tracer = trace.get_tracer("jal-sakshi")


def configure() -> bool:
    if not os.environ.get("OTEL_EXPORTER_OTLP_ENDPOINT"):
        return False
    from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor

    provider = TracerProvider(resource=Resource.create({"service.name": "jal-sakshi-api"}))
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))
    trace.set_tracer_provider(provider)
    return True


@contextmanager
def span(name: str, **facts):
    with _tracer.start_as_current_span(name) as live:
        for key, value in facts.items():
            live.set_attribute(f"jal_sakshi.{key}", value)
        yield live
