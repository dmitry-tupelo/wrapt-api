import { applyDecorators } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiResponse,
  type ApiResponseOptions,
  getSchemaPath,
} from '@nestjs/swagger';
import { PROBLEM_CONTENT_TYPE } from './problem-details.js';
import { ProblemDetailsView } from './problem-details.view.js';

// What each status means across the API. A route with its own meaning
// (wrong password, taken email) uses ApiProblemResponse with a description.
const DESCRIPTIONS = {
  400: 'The request failed validation: see `errors` by field',
  401: 'Not signed in',
  403: 'Refused as cross-site: the request came from an untrusted origin',
  404: 'Not found, or belongs to another user',
  409: 'Conflicts with the current state',
} as const;

export type ProblemStatus = keyof typeof DESCRIPTIONS;

/** Options for an error response with a problem+json body. */
export function problemResponse(
  status: number,
  description: string,
): ApiResponseOptions {
  return {
    status,
    description,
    content: {
      [PROBLEM_CONTENT_TYPE]: {
        schema: { $ref: getSchemaPath(ProblemDetailsView) },
      },
    },
  };
}

/** One error response with a description specific to the route. */
export function ApiProblemResponse(status: number, description: string) {
  return applyDecorators(
    // Registers the schema: a bare $ref does not add it to the document.
    ApiExtraModels(ProblemDetailsView),
    ApiResponse(problemResponse(status, description)),
  );
}

/** Error responses with the descriptions shared across the API. */
export function ApiProblemResponses(...statuses: ProblemStatus[]) {
  return applyDecorators(
    ApiExtraModels(ProblemDetailsView),
    ...statuses.map((status) =>
      ApiResponse(problemResponse(status, DESCRIPTIONS[status])),
    ),
  );
}
