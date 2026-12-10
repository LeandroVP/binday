import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';

import { HomePage } from './home.page';

describe('HomePage', () => {
  let fixture: ComponentFixture<HomePage>;

  beforeEach(async () => {
    fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('uses the waste types from the shared package', () => {
    const text = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="waste-type-count"]')?.textContent;
    expect(text).toContain('7 waste types known');
  });
});
