import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
}

// Same version as the server (package.json in the repository root).
@Suppress("UNCHECKED_CAST")
val appVersion = (JsonSlurper().parse(rootDir.resolve("../package.json")) as Map<String, Any>)["version"] as String
val (major, minor, patch) = appVersion.split(".").map { it.takeWhile(Char::isDigit).toInt() }

android {
    namespace = "io.github.braeubjoern.vibelife.tv"
    compileSdk = 36
    buildFeatures {
        buildConfig = true // VERSION_NAME for the user agent
    }

    defaultConfig {
        applicationId = "io.github.braeubjoern.vibelife.tv"
        minSdk = 24
        targetSdk = 36
        versionCode = major * 10000 + minor * 100 + patch
        versionName = appVersion
    }

    // Release signing: your own key from the environment (VIBELIFE_KEYSTORE, …_PASSWORD, …_ALIAS);
    // without it the public debug key, only for test builds (the release workflow refuses it).
    val keystore = System.getenv("VIBELIFE_KEYSTORE")?.takeIf { it.isNotBlank() }
    signingConfigs {
        // Fixed debug key in the repository (not secret): every build has the same signature, so
        // a newer APK installs over an older one. A key of your own replaces it (see below).
        getByName("debug") {
            storeFile = rootDir.resolve("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("VIBELIFE_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("VIBELIFE_KEY_ALIAS")
                keyPassword = System.getenv("VIBELIFE_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (keystore != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        warningsAsErrors = false
    }
}
