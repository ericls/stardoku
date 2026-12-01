{
  description = "Stardoku: Expo / React Native dev environment";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f (pkgsFor system));

      pkgsFor =
        system:
        import nixpkgs {
          inherit system;
          config = {
            # The Android SDK is unfree and needs its license accepted.
            allowUnfree = true;
            android_sdk.accept_license = true;
          };
        };

      # One emulator image, shared by the SDK in the dev shell and the emulator launcher. These
      # arguments must match what `emulateApp` passes to composeAndroidPackages so both resolve
      # to the same store path (one SDK download, one adb version).
      androidFor =
        pkgs:
        let
          platformVersion = "35";
          systemImageType = "google_apis";
          abiVersion = if pkgs.stdenv.hostPlatform.isAarch64 then "arm64-v8a" else "x86_64";
          sdk =
            (pkgs.androidenv.composeAndroidPackages {
              includeEmulator = true;
              includeSystemImages = true;
              cmdLineToolsVersion = "8.0";
              platformVersions = [ platformVersion ];
              systemImageTypes = [ systemImageType ];
              abiVersions = [ abiVersion ];
            }).androidsdk;
          emulator = pkgs.androidenv.emulateApp {
            name = "stardoku-emulator";
            inherit platformVersion systemImageType abiVersion;
            deviceName = "stardoku";
            # Keep the virtual device between runs (expanded at runtime, not build time).
            androidUserHome = "$HOME/.local/share/stardoku-android";
            configOptions = {
              "hw.ramSize" = "4096";
              "hw.keyboard" = "yes";
              "hw.gpu.enabled" = "yes";
            };
          };
        in
        {
          inherit sdk emulator;
        };

      nodeTools = pkgs: [
        pkgs.nodejs_22
        pkgs.pnpm
        pkgs.watchman
        # Cloudflare's CLI, for `pnpm deploy:web` (Pages).
        pkgs.wrangler
      ];
    in
    {
      apps = forAllSystems (pkgs: {
        # nix run .#emulator — boots the emulator, returns once Android is ready.
        emulator = {
          type = "app";
          program = "${(androidFor pkgs).emulator}/bin/run-test-emulator";
        };
      });

      devShells = forAllSystems (
        pkgs:
        let
          android = androidFor pkgs;
        in
        {
          # Node only: run the app in Expo Go on a phone.
          default = pkgs.mkShell {
            packages = nodeTools pkgs;
            shellHook = ''
              echo "stardoku: node $(node --version), pnpm $(pnpm --version)"
              echo "  pnpm install && pnpm start   # then scan the QR code with Expo Go (or press w for web)"
            '';
          };

          # Node + Android SDK + emulator: run the app on this machine.
          android = pkgs.mkShell {
            packages = nodeTools pkgs ++ [
              android.sdk
              android.emulator
            ];
            ANDROID_HOME = "${android.sdk}/libexec/android-sdk";
            ANDROID_SDK_ROOT = "${android.sdk}/libexec/android-sdk";
            shellHook = ''
              export ANDROID_USER_HOME="$HOME/.local/share/stardoku-android"
              export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
              echo "stardoku: node $(node --version), pnpm $(pnpm --version), Android SDK at $ANDROID_HOME"
              echo "  run-test-emulator                 # boot the emulator (waits until ready)"
              echo "  pnpm install && pnpm android"
            '';
          };
        }
      );
    };
}
