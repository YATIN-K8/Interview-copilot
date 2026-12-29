# Meet client lifecycle

This patch applies to the Antifirm Meet backend with the interview admission changes already installed. It closes the custom HTTP session on normal exit and on SDK shutdown errors. Default SDK clients retain their own session lifecycle.

Run these checks from the Meet root using the patch path in your Antifirm checkout.

```sh
git apply --check /path/to/Antifirm/deploy/meet/livekit-session.patch
git apply /path/to/Antifirm/deploy/meet/livekit-session.patch
```

Run the backend tests in core/tests/test_utils.py in the development test environment. Reload the API workers gracefully. Restart the interview report worker only when its queue is idle. Run a disposable two-participant session and verify report delivery. To roll back the change, check and apply the same patch with the reverse flag (-R), then reload the workers again. Do not replace the host's configuration.
