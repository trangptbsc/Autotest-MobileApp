/**
 * Dynamic test data generation (Faker) — use this instead of hardcoded
 * fixtures whenever a test needs "a valid but unique" record (new user
 * registration, new order, etc.) so parallel workers never collide on the
 * same email/username.
 */
import { faker } from '@faker-js/faker';

export interface TestUser {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone: string;
}

export interface TestOrder {
  orderId: string;
  productName: string;
  quantity: number;
  price: number;
}

/** Generates a unique, realistic user. Suffix guarantees no cross-worker collisions. */
export function buildUser(overrides: Partial<TestUser> = {}): TestUser {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  const uniqueSuffix = `${process.pid}.${faker.string.alphanumeric(6)}`;

  return {
    firstName,
    lastName,
    email: faker.internet
      .email({ firstName, lastName: `${lastName}.${uniqueSuffix}` })
      .toLowerCase(),
    password: faker.internet.password({ length: 12, prefix: 'Aa1!' }),
    phone: faker.phone.number(),
    ...overrides,
  };
}

export function buildOrder(overrides: Partial<TestOrder> = {}): TestOrder {
  return {
    orderId: faker.string.uuid(),
    productName: faker.commerce.productName(),
    quantity: faker.number.int({ min: 1, max: 10 }),
    price: Number(faker.commerce.price({ min: 1, max: 500 })),
    ...overrides,
  };
}

/** Builds N unique records — handy for bulk/data-driven scenarios. */
export function buildMany<T>(builder: (i: number) => T, count: number): T[] {
  return Array.from({ length: count }, (_, i) => builder(i));
}
