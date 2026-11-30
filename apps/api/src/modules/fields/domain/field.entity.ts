export type FieldStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';

export interface FieldProps {
  id: string;
  ownerUserId: string;
  name: string;
  address: string;
  status: FieldStatus;
}

export class Field {
  readonly id: string;
  readonly ownerUserId: string;
  readonly name: string;
  readonly address: string;
  readonly status: FieldStatus;

  constructor(props: FieldProps) {
    if (!props.id.trim() || !props.ownerUserId.trim()) {
      throw new TypeError('Field and owner ids are required.');
    }
    if (!props.name.trim() || !props.address.trim()) {
      throw new TypeError('Field name and address are required.');
    }

    this.id = props.id;
    this.ownerUserId = props.ownerUserId;
    this.name = props.name.trim();
    this.address = props.address.trim();
    this.status = props.status;
  }
}
