import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

@Component({
  selector: 'app-join-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './join-form.component.html',
  styleUrl: './join-form.component.scss',
})
export class JoinFormComponent {
  @Output() join = new EventEmitter<string>();

  readonly joinForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(32)]],
  });

  constructor(private readonly fb: FormBuilder) {}

  onSubmit(): void {
    if (this.joinForm.invalid) {
      this.joinForm.markAllAsTouched();
      return;
    }
    this.join.emit(this.joinForm.controls.name.value.trim());
  }
}

