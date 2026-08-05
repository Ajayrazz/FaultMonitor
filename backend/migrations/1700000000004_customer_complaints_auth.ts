import { MigrationBuilder } from 'node-pg-migrate';

export async function up(pgm: MigrationBuilder): Promise<void> {
  // 1. Complaint Status Enum
  pgm.createType('complaint_status_enum', ['open', 'investigating', 'resolved']);

  // 2. Customer Complaints Table
  pgm.createTable('customer_complaints', {
    id: { type: 'serial', primaryKey: true },
    customer_name: { type: 'varchar(255)', notNull: true },
    phone: { type: 'varchar(50)', notNull: true },
    address_description: { type: 'text', notNull: true },
    status: { type: 'complaint_status_enum', notNull: true, default: 'open' },
    created_at: {
      type: 'timestamp',
      notNull: true,
      default: pgm.func('now()'),
    },
  });

  // 3. Operators Table for Auth
  pgm.createTable('operators', {
    id: { type: 'serial', primaryKey: true },
    username: { type: 'varchar(255)', notNull: true, unique: true },
    password_hash: { type: 'varchar(255)', notNull: true },
    created_at: {
      type: 'timestamp',
      notNull: true,
      default: pgm.func('now()'),
    },
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable('operators');
  pgm.dropTable('customer_complaints');
  pgm.dropType('complaint_status_enum');
}
