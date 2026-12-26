"""Application logging setup with sensitive-value protection."""

import logging

SENSITIVE_KEYWORDS = ("api_key", "password", "secret", "token", "authorization")


class SensitiveDataFilter(logging.Filter):
    """Best-effort guard to keep obvious secrets out of log lines."""

    def filter(self, record: logging.LogRecord) -> bool:
        message = str(record.getMessage()).lower()
        if any(keyword in message for keyword in ("bearer ", "aiza", "sk-")):
            record.msg = "[REDACTED SENSITIVE LOG MESSAGE]"
            record.args = ()
        return True


def configure_logging(debug: bool = False) -> None:
    level = logging.DEBUG if debug else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    root_logger = logging.getLogger()
    root_logger.addFilter(SensitiveDataFilter())
