import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { SHARE_TOKEN_PATTERN } from './share-token.js';

@Injectable()
export class ParseShareTokenPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!SHARE_TOKEN_PATTERN.test(value)) {
      throw new BadRequestException('Invalid share token');
    }
    return value;
  }
}
