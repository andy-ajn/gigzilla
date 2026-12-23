# Release starters

Starting points for an app's CI and release pipeline. The `release` agent copies the one
that fits into `.github/workflows/` and adapts it; nothing here runs until it's copied.

| File | For | Does |
| --- | --- | --- |
| `workflows/android-ci.yml` | Android apps | Unit tests and a debug APK on every push to `main` and every pull request |
| `workflows/android-release.yml` | Android apps | A signed release APK published as a GitHub Release when a `v*` tag is pushed |
| `workflows/web-pages.yml` | Static web apps | Tests (if there's a `package.json`) and a GitHub Pages deploy on every push to `main` |

If the app already has a workflow that does the same job, adapt that one instead of adding
a second.

## Android: one-time signing setup (the user does this)

A release APK must be signed with the same key every time, or Android refuses to install
an update over the previous version. The key is created once, kept safe outside the repo,
and given to GitHub as secrets. Agents never create, read or commit the key.

**1. Create the key** (PowerShell, on the user's PC; `keytool` comes with Android Studio's
Java runtime). Choose a strong password and store it in a password manager.

```powershell
keytool -genkeypair -v -keystore "$HOME\Documents\<app>-release.keystore" -alias <app> -keyalg RSA -keysize 2048 -validity 10000
```

Back up the `.keystore` file somewhere safe outside the repo. If it's lost, existing
installs can't be updated; users would have to uninstall and reinstall.

**2. Add four repository secrets** in GitHub: the repo > Settings > Secrets and variables >
Actions > New repository secret. Or with the GitHub CLI from the repo folder:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Documents\<app>-release.keystore")) | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set ANDROID_KEYSTORE_PASSWORD
gh secret set ANDROID_KEY_ALIAS
gh secret set ANDROID_KEY_PASSWORD
```

`gh secret set NAME` with no value prompts for it, so the password never appears in the
terminal history. If you didn't set a separate key password, use the keystore password for
`ANDROID_KEY_PASSWORD`.

**3. Signing block in `app/build.gradle`** (the agent adds this; it's safe to commit
because it reads the secrets from environment variables at build time). Groovy DSL:

```groovy
android {
    signingConfigs {
        release {
            def keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (keystorePath) {
                storeFile = file(keystorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                signingConfig = signingConfigs.release
            }
        }
    }
}
```

For `build.gradle.kts` (Kotlin DSL), use `create("release") { ... }` with
`storeFile = file(path)` and `signingConfig = signingConfigs.getByName("release")`.

Without the environment variables (a normal local build), the release APK is simply left
unsigned, so local builds keep working.

**4. Switching from debug builds.** Phones that have a debug-signed build installed must
uninstall it once before installing the first signed release. After that, each new release
installs over the previous one.

## Web: GitHub Pages setup (the user does this once)

In the repo: Settings > Pages > Build and deployment > Source: **GitHub Actions**. A site
that was published from a branch before switches to the workflow's output on the next push
to `main`.
