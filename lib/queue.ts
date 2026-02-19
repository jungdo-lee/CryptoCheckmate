interface QueueItem {
  job: any;
  timestamp: Date;
}

export class JobQueue {
  private queue: QueueItem[] = [];
  private maxConcurrent: number = 3;
  private activeJobs: number = 0;

  async add(job: any, processor: (job: any) => Promise<void>): Promise<void> {
    this.queue.push({ job, timestamp: new Date() });
    console.log(`📋 Queue: Job added (pending: ${this.queue.length}, active: ${this.activeJobs})`);
    this.processNext(processor);
  }

  private async processNext(processor: (job: any) => Promise<void>): Promise<void> {
    if (this.activeJobs >= this.maxConcurrent || this.queue.length === 0) return;
    const item = this.queue.shift();
    if (!item) return;
    this.activeJobs++;
    try {
      await processor(item.job);
    } catch (error) {
      console.error(`❌ Queue Error:`, error);
    } finally {
      this.activeJobs--;
      console.log(`📋 Queue: Job done (pending: ${this.queue.length}, active: ${this.activeJobs})`);
      this.processNext(processor);
    }
  }
}
