# ProGuard / R8 keep rules for Bluchart native modules & React Native bridge
-keep class com.bluchart.app.** { *; }
-keep class com.facebook.react.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.swmansion.** { *; }

# BLE (react-native-ble-plx & RxAndroidBle2)
-keep class com.bleplx.** { *; }
-keep class com.polidea.rxandroidble2.** { *; }
-dontwarn com.polidea.rxandroidble2.**

# Bluetooth Classic (react-native-bluetooth-classic)
-keep class kjd.reactnative.bluetooth.** { *; }
-dontwarn kjd.reactnative.bluetooth.**

# Expo Modules & SQLite
-keep class expo.modules.** { *; }
-keep class expo.modules.sqlite.** { *; }
-keepclassmembers class * extends expo.modules.kotlin.modules.Module { *; }
