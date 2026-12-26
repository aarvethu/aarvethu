/// <reference path="../types/playwright-test.d.ts" />
import { Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

export const MIN_VIDEO_BYTES = 20 * 1024;

// Recording-only pacing overlay for story clips lives in
// `e2e/helpers/demoDirector.ts`; import it inside the clip's recording
// context only, never in the clean geometryAudit pass.

export interface RecordedClip {
  file: string;
  bytes: number;
}

export class VideoRecorder {
  private readonly targetFile: string;

  constructor(targetFile: string) {
    this.targetFile = targetFile;
  }

  async finish(page: Page): Promise<RecordedClip> {
    const video = page.video();
    if (!video) {
      throw new Error('No video recording available; enable recordVideo in the Playwright context.');
    }
    await page.close();
    fs.mkdirSync(path.dirname(this.targetFile), { recursive: true });
    await video.saveAs(this.targetFile);
    const stat = fs.statSync(this.targetFile);
    if (stat.size <= MIN_VIDEO_BYTES) {
      throw new Error(`Recorded video ${this.targetFile} is too small (${stat.size} bytes); clip is not valid.`);
    }
    return { file: this.targetFile, bytes: stat.size };
  }
}

export function clipPath(chapterDir: string, clipTitle: string): string {
  const file = clipTitle.endsWith('.webm') ? clipTitle : `${clipTitle}.webm`;
  return path.join(chapterDir, file);
}
