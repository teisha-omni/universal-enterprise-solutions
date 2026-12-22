import unittest
from health import summarize


def report(errors=0, status=200):
    def row(code, count):
        return dict(count=count, dimensions=dict(edgeResponseStatus=code))
    zone = dict(total=[dict(count=20)], errors=[row(530, errors)], capture=[row(status, 1)])
    return dict(data=dict(viewer=dict(zones=[zone])))


class Health(unittest.TestCase):
    def test_alert_details(self):
        from health import findings
        self.assertEqual(findings(report(0, 403)), ["capture HTTP 403 (access denied, cause unknown) x1"])
        self.assertEqual(findings(report(5, 500)), ["capture HTTP 500 (server error) x1", "zone 5xx x5"])

    def test_threshold(self):
        self.assertFalse(summarize(report(4)))
        self.assertTrue(summarize(report(5)))

    def test_single_capture(self):
        for status in (403, 429, 500, 530):
            self.assertTrue(summarize(report(1, status)))

    def test_unavailable(self):
        for data in (dict(errors=[{}]), dict(data=dict(viewer=dict(zones=[])))):
            with self.assertRaises(ValueError):
                summarize(data)


class Coverage(unittest.TestCase):
    def test_intervals(self):
        from datetime import datetime, timezone, timedelta
        from health import check
        now = datetime(2026, 12, 21, 1, 0, tzinfo=timezone.utc)
        windows = []

        def fetch(start, end):
            windows.append((start, end))
            return report(4)

        self.assertFalse(check(now, fetch))
        self.assertEqual(windows, [(now - timedelta(minutes=35+i), now - timedelta(minutes=5+i))
                                   for i in range(0, 91, 15)])

    def test_failures_dont_skip_older_intervals(self):
        from datetime import datetime, timezone
        from unittest.mock import Mock
        from health import check
        for bad in [TimeoutError(), report(5), report(0, 403)]:
            fetch = Mock(side_effect=[report(), bad] + [report()] * 5)
            self.assertTrue(check(datetime.now(timezone.utc), fetch))
            self.assertEqual(fetch.call_count, 7)
