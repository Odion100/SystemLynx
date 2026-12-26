# A certificate nothing trusts

`self-signed.cert.pem` / `self-signed.key.pem` — CN=localhost, self-signed, 100-year expiry.
Generated once so no test has to shell out to `openssl`, which would make the slowest and least
reliable part of a TLS test its own setup.

**It lives HERE, outside `systemlynx/`, for one reason: `package.json`'s `files` array ships the
whole `systemlynx` folder — tests included — so a key under `systemlynx/Client/tests/` would be
published to every consumer in the npm tarball.** `testbed/` is not in `files`. Checked with
`npm pack --dry-run`, which matched the fixture twice before the move and zero times after.

It is a throwaway localhost key with no value and nothing depends on its secrecy. It is still not
something to publish.

Read by `systemlynx/Client/tests/insecureTlsIsMirrored.test.js` and the `Test.Client` door in
`testbed/test-service.js` (G-31 Fix 1).
