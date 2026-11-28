export {};

declare global {
  interface PaydayDesktopApi {
    isElectron: true;
    platform: string;
    appInfo: () => Promise<{
      version: string;
      platform: string;
      versions: { electron: string; chrome: string; node: string };
    }>;
    openExternal: (url: string) => Promise<unknown>;
    onMenuAction: (callback: (action: string) => void) => () => void;
    onDeepLink: (callback: (url: string) => void) => () => void;
  }

  interface Window {
    paydayDesktop?: PaydayDesktopApi;
  }
}
