export class ApiResponse {
  constructor(message, data) {
    this.success = true;
    this.message = message;
    if (data !== undefined) this.data = data;
  }
}
