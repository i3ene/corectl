import { IServerBlock } from './server-block';

export interface ICorefile {
  serverBlocks: IServerBlock[];
  snippets: IServerBlock[];
  imports: string[];
}
