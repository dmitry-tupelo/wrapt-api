import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ProblemDetails } from './problem-details.js';

// The OpenAPI side of ProblemDetails: `implements` keeps the two in step.
// Explicit @ApiProperty everywhere: the plugin cannot express
// Record<string, string[]>, and examples make Swagger UI readable.
export class ProblemDetailsView implements ProblemDetails {
  @ApiProperty({ example: 'about:blank' })
  type!: string;

  /** The standard reason phrase of the status code. */
  @ApiProperty({ example: 'Not Found' })
  title!: string;

  @ApiProperty({ example: 404 })
  status!: number;

  /** Left out when it would only repeat the title. */
  @ApiPropertyOptional({ example: 'Wishlist not found' })
  detail?: string;

  /** The request path, without the query string. */
  @ApiProperty({
    example: '/v1/wishlists/0193b3c4-7f1e-7a2b-9c3d-4e5f6a7b8c9d',
  })
  instance!: string;

  /** The same id as the X-Request-Id header and the server logs. */
  @ApiProperty({ example: '0193b3c4-8a2d-7c4e-b1f0-2a3b4c5d6e7f' })
  requestId!: string;

  /** A machine-readable error code, when the error has one. */
  @ApiPropertyOptional()
  code?: string;

  /** Validation messages by field; nested fields as paths (price.amount). */
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'array', items: { type: 'string' } },
    example: { title: ['title should not be empty'] },
  })
  errors?: Record<string, string[]>;
}
