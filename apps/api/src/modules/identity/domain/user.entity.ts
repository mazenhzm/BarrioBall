export type AccountStatus = 'ACTIVE' | 'SUSPENDED';

export interface UserProps {
  id: string;
  displayName: string;
  status: AccountStatus;
}

export class User {
  readonly id: string;
  readonly displayName: string;
  readonly status: AccountStatus;

  constructor(props: UserProps) {
    if (!props.id.trim()) {
      throw new TypeError('User id is required.');
    }
    if (!props.displayName.trim()) {
      throw new TypeError('User display name is required.');
    }

    this.id = props.id;
    this.displayName = props.displayName.trim();
    this.status = props.status;
  }
}
