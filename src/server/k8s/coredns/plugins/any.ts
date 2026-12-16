import { IAny, IAnyPlugin } from '@corectl/shared/coredns/plugins/any';
import { Plugin } from '@corectl/server/k8s/coredns/plugin';

export class Any implements IAny {}

export class AnyPlugin extends Plugin<Any> implements IAnyPlugin {
  public readonly name = 'any';
  public config: Any = new Any();

  public override toString(): string {
    return this.name;
  }

  public static override parse(_config: string): AnyPlugin {
    return new AnyPlugin();
  }
}
