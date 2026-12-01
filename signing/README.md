# Debug signing key

`debug.p12` is a PKCS12 keystore committed on purpose: every APK is signed with the same key,
so a new build installs over the old one and keeps saved progress. Debug-only, not a secret.
Do not delete or regenerate it (a new key forces an uninstall of the old app).

- Store type: PKCS12
- Alias: `superkoydebug`
- Store and key password: `android`
- Valid about 27 years, RSA 2048

It was made with OpenSSL (no Java needed):
```
openssl req -x509 -newkey rsa:2048 -nodes -keyout k.pem -out c.pem -days 10000 -subj "/CN=Super Koy Debug/O=Super Koy Adventure"
openssl pkcs12 -export -inkey k.pem -in c.pem -name superkoydebug -passout pass:android -out debug.p12
```
CI copies it into the Android project via `scripts/patch-android.mjs`.
