import unittest
from health import summarize


def report(errors=0, status=200):
    def row(code, count):
        return dict(count=count, dimensions=dict(edgeResponseStatus=code))
    zone = dict(total=[dict(count=20)], errors=[row(530, errors)], capture=[row(status, 1)])
    return dict(data=dict(viewer=dict(zones=[zone])))


class Health(unittest.TestCase):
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
