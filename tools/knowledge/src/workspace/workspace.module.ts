import { Global, Module } from '@nestjs/common';

import { WorkspaceRoot, workspaceRootProvider } from './workspace-root.ts';

/** One WorkspaceRoot per process: the roots interceptor feeds it the client's roots, the knowledge service reads it. */
@Global()
@Module({
	providers: [workspaceRootProvider],
	exports: [WorkspaceRoot],
})
export class WorkspaceModule {}
