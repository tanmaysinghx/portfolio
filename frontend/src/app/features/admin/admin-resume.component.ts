import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { AdminApiService, ResumeContact, ResumeReport, message } from './admin-api.service';

@Component({
  selector: 'app-admin-resume', imports: [DatePipe, DecimalPipe], styleUrl: './admin.component.scss',
  template: `
    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
    @if (data(); as report) {
      <section class="metrics" aria-label="Résumé totals">
        <article class="panel metric"><p>People</p><strong>{{ report.people | number }}</strong><span>Different visitors who downloaded it</span></article>
        <article class="panel metric"><p>Downloads</p><strong>{{ report.downloads | number }}</strong><span>@for (s of report.sources; track s.source) { {{ names[s.source] || s.source }} {{ s.downloads }}{{ $last ? '' : ' · ' }} } @empty { Every click on a résumé link }</span></article>
        <article class="panel metric"><p>Left their details</p><strong>{{ report.contacts.length | number }}</strong><span>From the optional form</span></article>
      </section>
      <section class="panel"><h2>Who got in touch</h2>
        @for (contact of report.contacts; track contact.id) {
          <article class="contact"><div><strong>{{ contact.name || 'No name given' }}</strong>@if (contact.company) { <span class="muted"> · {{ contact.company }}</span> }
            @if (contact.email) { <div><a [href]="'mailto:' + contact.email">{{ contact.email }}</a></div> }
            @if (contact.message) { <p class="message">{{ contact.message }}</p> }
            <small>{{ contact.createdAt | date:'medium' }}</small></div>
            @if (removing() === contact.id) {
              <div class="actions"><button class="small danger" (click)="remove(contact)">Delete for good</button><button class="small" (click)="removing.set('')">Keep</button></div>
            } @else { <button class="small" (click)="removing.set(contact.id)">Delete</button> }
          </article>
        } @empty { <p class="empty">Nobody has filled in the form yet.</p> }
      </section>
    } @else if (!error()) { <p class="empty" role="status">Loading…</p> }`
})
export class AdminResumeComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  data = signal<ResumeReport | null>(null); error = signal(''); removing = signal('');
  readonly names: Record<string, string> = { hero: 'Home page', footer: 'Footer', search: 'Search' };
  ngOnInit() { void this.load(); }
  async load() {
    try { this.data.set(await this.api.get<ResumeReport>('/resume')); this.error.set(''); } catch (e) { this.error.set(message(e)); }
  }
  async remove(contact: ResumeContact) {
    try { await this.api.delete(`/resume/contacts/${contact.id}`); this.removing.set(''); await this.load(); } catch (e) { this.error.set(message(e)); }
  }
}
