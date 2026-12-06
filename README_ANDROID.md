# VolleyK · Empaquetado Android con Capacitor

Guía rápida para compilar la PWA de **VolleyK** (`es.kosak.volleyk`) como aplicación nativa Android y generar el archivo **Android App Bundle (`.aab`)** para **Google Play Console**.

## Requisitos previos
- **Node.js** 18+ y **npm**
- **Android Studio** (con Android SDK y JDK 17+ instalados)

## 1. Instalar dependencias y crear el proyecto Android

```bash
npm install
npm run cap:add
npm run cap:sync
```

> Nota: Cada vez que modifiques archivos dentro de `public/`, ejecuta `npm run cap:sync` para copiar los cambios al proyecto nativo Android.

## 2. Abrir en Android Studio

```bash
npm run cap:open
```

## 3. Generar el Android App Bundle (`.aab`) firmado

1. En Android Studio, espera a que finalice la sincronización de Gradle.
2. Ve al menú superior: **Build > Generate Signed Bundle / APK...**
3. Selecciona **Android App Bundle** y pulsa **Next**.
4. Crea o selecciona tu **Key store** (`.jks`) de firma de producción y completa los alias/contraseñas.
5. Selecciona la variante **release** y pulsa **Create**.
6. El archivo generado se guardará en `android/app/release/app-release.aab`, listo para subirlo a **Google Play Console**.
