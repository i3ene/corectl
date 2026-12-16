import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CorefileService } from './corefile.service';

describe('Corefile drafts', () => {
  let service: CorefileService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CorefileService);
    http = TestBed.inject(HttpTestingController);
  });

  it('retains a draft after conflicts and saves only explicitly applied edits', async () => {
    const load = service.load();
    http.expectOne('/api/corefile').flush({ source: '. {\n errors\n}', resourceVersion: '1' });
    await load;
    service.update('. {\n errors\n log\n}');
    const editor = Symbol();
    service.markPending(editor, true);
    expect(await service.save()).toBe(false);
    http.expectNone('/api/corefile');
    service.markPending(editor, false);
    const save = service.save();
    const request = http.expectOne('/api/corefile');
    expect(request.request.body).toEqual({ source: service.source(), resourceVersion: '1' });
    request.flush({ message: 'Reload before saving.' }, { status: 409, statusText: 'Conflict' });
    await Promise.resolve();
    http
      .expectOne('/api/corefile')
      .flush({ source: '. {\n errors\n cache 30\n}', resourceVersion: '2' });
    expect(await save).toBe(false);
    expect(service.dirty()).toBe(true);
    expect(service.error()).toContain('Review');
    expect(service.source()).toContain('log');
    expect(service.remoteChange()?.resourceVersion).toBe('2');
    expect(service.saveEvents()).toEqual([]);
    service.keepLocalChanges();
    const retry = service.save();
    const retryRequest = http.expectOne('/api/corefile');
    expect(retryRequest.request.body.resourceVersion).toBe('2');
    retryRequest.flush({ source: service.source(), resourceVersion: '3' });
    expect(await retry).toBe(true);
    expect(service.dirty()).toBe(false);
    expect(service.saveEvents()).toHaveLength(1);
    expect(service.saveEvents()[0]).toBeTypeOf('number');
    http.verify();
  });

  it('merges non-conflicting local and remote edits while retaining the remote base', async () => {
    const base = '. {\n  errors\n  cache 30\n}\n';
    const load = service.load();
    http.expectOne('/api/corefile').flush({ source: base, resourceVersion: '1' });
    await load;
    service.update('. {\n  log\n  cache 30\n}\n');
    service.receiveRemote({
      source: '. {\n  errors\n  cache 60\n}\n',
      resourceVersion: '2',
    });

    expect(service.mergeRemoteChanges()).toBe(true);
    expect(service.source()).toBe('. {\n  log\n  cache 60\n}\n');
    expect(service.saved()).toBe('. {\n  errors\n  cache 60\n}\n');
    expect(service.dirty()).toBe(true);

    const save = service.save();
    const request = http.expectOne('/api/corefile');
    expect(request.request.body.resourceVersion).toBe('2');
    request.flush({ source: service.source(), resourceVersion: '3' });
    expect(await save).toBe(true);
    http.verify();
  });

  it('requires an explicit choice for overlapping edits and preserves the chosen side', async () => {
    const base = '. {\n  cache 30\n}\n';
    const load = service.load();
    http.expectOne('/api/corefile').flush({ source: base, resourceVersion: '1' });
    await load;
    service.update('. {\n  cache 60\n}\n');
    service.receiveRemote({
      source: '. {\n  cache 120\n}\n',
      resourceVersion: '2',
    });

    expect(service.mergeRemoteChanges()).toBe(false);
    expect(service.remoteChange()?.resourceVersion).toBe('2');
    expect(service.source()).toBe('. {\n  cache 60\n}\n');
    expect(service.mergeRemoteChanges(['local'])).toBe(true);
    expect(service.source()).toBe('. {\n  cache 60\n}\n');
    expect(service.saved()).toBe('. {\n  cache 120\n}\n');
    expect(service.dirty()).toBe(true);
    http.verify();
  });

  it('adopts remote changes when clean and lets dirty clients keep or discard their draft', async () => {
    const load = service.load();
    http.expectOne('/api/corefile').flush({ source: '. {\n errors\n}', resourceVersion: '1' });
    await load;

    service.receiveRemote({ source: '. {\n log\n}', resourceVersion: '2' });
    expect(service.source()).toBe('. {\n log\n}');
    expect(service.dirty()).toBe(false);
    expect(service.remoteChange()).toBeNull();

    service.update('. {\n log\n cache\n}');
    const remote = { source: '. {\n whoami\n}', resourceVersion: '3' };
    service.receiveRemote(remote);
    expect(service.remoteChange()).toEqual(remote);
    expect(service.source()).toContain('cache');

    service.keepLocalChanges();
    expect(service.remoteChange()).toBeNull();
    expect(service.dirty()).toBe(true);
    const save = service.save();
    // The server announces the saved revision before the PUT response arrives.
    service.receiveRemote({ source: service.source(), resourceVersion: '4' });
    const request = http.expectOne('/api/corefile');
    expect(request.request.body.resourceVersion).toBe('3');
    request.flush({ source: service.source(), resourceVersion: '4' });
    await save;
    expect(service.remoteChange()).toBeNull();
    expect(service.dirty()).toBe(false);
    http.verify();
  });
});
