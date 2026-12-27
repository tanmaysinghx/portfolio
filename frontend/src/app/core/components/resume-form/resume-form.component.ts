import { AfterViewInit, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ResumeService } from '../../services/resume.service';

/** Shown once after a résumé download. Nothing in it is required. */
@Component({
  selector: 'app-resume-form', imports: [FormsModule],
  template: `
    <dialog #dialog aria-labelledby="resume-form-title" (close)="resume.close()">
      @if (sent()) {
        <h2 id="resume-form-title">Thank you</h2><p>Your details are with Tanmay.</p>
        <div class="buttons"><button type="button" class="primary-cta" (click)="dialog.close()">Close</button></div>
      } @else {
        <h2 id="resume-form-title">Thanks for downloading my résumé</h2>
        <p>If you’d like to stay in touch, tell me who you are. This is completely optional, and you can fill in as little as you like.</p>
        <form (ngSubmit)="send()" novalidate>
          <label>Name<input name="name" maxlength="60" autocomplete="name" [(ngModel)]="details.name"></label>
          <label>Email<input name="email" type="email" maxlength="254" autocomplete="email" [(ngModel)]="details.email"></label>
          <label>Company<input name="company" maxlength="100" autocomplete="organization" [(ngModel)]="details.company"></label>
          <label>Message<textarea name="message" rows="3" maxlength="1000" [(ngModel)]="details.message"></textarea></label>
          <label class="website" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" [(ngModel)]="details.website"></label>
          <p class="note">Only Tanmay sees this. It’s used to reply to you and isn’t shared. <a href="/privacy" target="_blank">Privacy</a></p>
          @if (error()) { <p class="problem" role="alert">{{ error() }}</p> }
          <div class="buttons"><button type="submit" class="primary-cta" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Send' }}</button>
            <button type="button" class="skip" (click)="dialog.close()">No thanks</button></div>
        </form>
      }
    </dialog>`,
  styles: [`
    dialog { width: min(440px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); overflow-y: auto; margin: auto; border: 1px solid var(--hair-2); background: var(--surface-raised); color: var(--fg); padding: 28px; }
    dialog::backdrop { background: rgb(0 0 0 / .4); }
    h2 { font-size: 22px; font-weight: 500; letter-spacing: -.02em; margin: 0 0 8px; }
    p { font-size: 14px; line-height: 1.55; color: var(--muted); margin: 0 0 16px; }
    form { display: grid; gap: 14px; } label { display: grid; gap: 5px; font-size: 13px; }
    input, textarea { font: inherit; font-size: 15px; color: var(--fg); background: var(--bg); border: 1px solid var(--hair-2); padding: 9px 11px; width: 100%; box-sizing: border-box; resize: vertical; }
    .website { position: absolute; left: -9999px; } .note { font-size: 12px; margin: 0; } .problem { color: #a3261d; margin: 0; }
    .buttons { display: flex; gap: 16px; align-items: center; } .skip { background: none; border: 0; font: inherit; font-size: 13px; color: var(--muted); cursor: pointer; padding: 10px 4px; text-decoration: underline; }
    :is(input, textarea, button):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  `]
})
export class ResumeFormComponent implements AfterViewInit {
  readonly resume = inject(ResumeService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  details = { name: '', email: '', company: '', message: '', website: '' };
  busy = signal(false); sent = signal(false); error = signal('');

  ngAfterViewInit(): void { this.dialog().nativeElement.showModal(); }

  async send(): Promise<void> {
    this.busy.set(true); this.error.set('');
    try { await this.resume.send(this.details); this.sent.set(true); }
    catch (e) { this.error.set((e as Error).message); }
    finally { this.busy.set(false); }
  }
}
