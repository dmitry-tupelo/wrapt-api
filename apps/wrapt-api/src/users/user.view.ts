// A class, not a type alias: the Swagger plugin reads classes only,
// so the response gets its own schema in the OpenAPI document.
export class UserView {
  id!: string;
  email!: string;
  createdAt!: Date;
}
