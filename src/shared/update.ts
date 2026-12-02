// What the updater tells the window, in every app.

export interface UpdateState {
  /** Installed, so it can update itself. */
  installed: boolean;
  version: string;
  activity: '' | 'checking' | 'downloading';
  percent: number;
  /** The version that is downloaded and can be installed. */
  ready: string;
  /** When it last looked. 0 = not yet. */
  checked: number;
  error: string;
}
