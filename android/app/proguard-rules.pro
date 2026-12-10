# Preserve annotations, generics, and Kotlin Metadata required by Expo Modules DSL, TurboModules, and R8 reflection
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,AnnotationDefault
-keep class kotlin.Metadata { *; }

# ProGuard / R8 keep rules for Bluchart native modules, Hermes, and React Native bridge
-keep class com.bluchart.app.** { *; }
-keep class com.facebook.react.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.swmansion.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }
-keep class com.horcrux.svg.** { *; }

# Preserve reflection-loaded classes and no-arg constructors for react-native-ble-plx & RxAndroidBle2
-keep class com.bleplx.** { *; }
-keepclassmembers class com.bleplx.** {
    public <init>(...);
    <init>();
}
-keep class com.polidea.rxandroidble2.** { *; }
-keepclassmembers class com.polidea.rxandroidble2.** {
    public <init>(...);
    <init>();
}
-keep class io.reactivex.** { *; }
-keep class com.jakewharton.rxrelay2.** { *; }
-dontwarn com.polidea.rxandroidble2.**
-dontwarn io.reactivex.**

# Preserve Bluetooth Classic (react-native-bluetooth-classic) reflection classes & constructors
-keep class kjd.reactnative.bluetooth.** { *; }
-keepclassmembers class kjd.reactnative.bluetooth.** {
    public <init>(...);
    <init>();
}
-dontwarn kjd.reactnative.bluetooth.**

# Preserve Expo Modules & expo-sqlite reflection classes and no-arg constructors
-keep class expo.modules.** { *; }
-keep class expo.modules.sqlite.** { *; }
-keepclassmembers class expo.modules.sqlite.** {
    public <init>(...);
    <init>();
    *;
}
-keepclassmembers class * extends expo.modules.kotlin.modules.Module {
    public <init>(...);
    <init>();
    *;
}
-keepclassmembers class * extends expo.modules.kotlin.records.Record {
    public <init>(...);
    <init>();
    *;
}

# Preserve AndroidX Room, SQLite, WorkManager & Startup Initializer classes & constructors
-keep class androidx.room.** { *; }
-keepclassmembers class androidx.room.** {
    public <init>(...);
    <init>();
}
-keep class * extends androidx.room.RoomDatabase {
    public <init>(...);
    <init>();
}
-keep class androidx.sqlite.** { *; }
-keepclassmembers class androidx.sqlite.** {
    public <init>(...);
    <init>();
}
-keep class androidx.work.** { *; }
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
    public <init>(...);
}
-keep class * extends androidx.work.Worker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class * extends androidx.work.CoroutineWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class * extends androidx.startup.Initializer {
    public <init>();
}

-dontwarn expo.modules.av.**
-dontwarn expo.modules.core.interfaces.services.KeepAwakeManager
-dontwarn expo.modules.kotlin.types.AnyTypeProvider
-dontwarn expo.modules.kotlin.types.LazyKType
-dontwarn javax.annotation.**
-dontwarn com.google.errorprone.**
-dontwarn org.codehaus.mojo.animal_sniffer.**
