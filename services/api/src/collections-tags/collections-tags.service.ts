import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service';
import {
  CollectionRow,
  collections,
  itemCollections,
  itemTags,
  mediaItems,
  TagRow,
  tags,
} from '../database/schema';
import { RedisService } from '../redis/redis.service';
import { SyncService } from '../sync/sync.service';
import {
  CreateCollectionDto,
  CreateTagDto,
  UpdateCollectionDto,
} from './collections-tags.dto';

export interface CollectionView {
  id: string;
  userId: string;
  name: string;
  icon: string | null;
  color: string | null;
  itemsCount: number;
  createdAt: string;
}

export interface TagView {
  id: string;
  userId: string;
  name: string;
  itemsCount: number;
  createdAt: string;
}

@Injectable()
export class CollectionsTagsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
    private readonly sync: SyncService,
  ) {}

  async listCollections(userId: string): Promise<CollectionView[]> {
    const rows = await this.database.db
      .select()
      .from(collections)
      .where(eq(collections.userId, userId))
      .orderBy(asc(collections.name));

    const counts = await this.database.db
      .select({
        collectionId: itemCollections.collectionId,
        cnt: count(),
      })
      .from(itemCollections)
      .innerJoin(collections, eq(itemCollections.collectionId, collections.id))
      .where(eq(collections.userId, userId))
      .groupBy(itemCollections.collectionId);

    const countMap = new Map(counts.map((c) => [c.collectionId, Number(c.cnt)]));

    return rows.map((row) =>
      this.serializeCollection(row, countMap.get(row.id) ?? 0),
    );
  }

  async createCollection(
    userId: string,
    dto: CreateCollectionDto,
  ): Promise<CollectionView> {
    const [created] = await this.database.db
      .insert(collections)
      .values({
        userId,
        name: dto.name,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
      })
      .returning();

    const seq = await this.sync.recordEvent(
      userId,
      'collection',
      created.id,
      'created',
      { name: created.name },
    );

    const view = this.serializeCollection(created, 0);
    await this.redis.publishUserEvent({
      type: 'collection.updated',
      userId,
      seq,
      payload: { action: 'created', collection: view },
    });

    return view;
  }

  async updateCollection(
    userId: string,
    id: string,
    dto: UpdateCollectionDto,
  ): Promise<CollectionView> {
    const updateValues: Partial<typeof collections.$inferInsert> = {};
    if (dto.name !== undefined) updateValues.name = dto.name;
    if (dto.icon !== undefined) updateValues.icon = dto.icon;
    if (dto.color !== undefined) updateValues.color = dto.color;

    const [updated] = await this.database.db
      .update(collections)
      .set(updateValues)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .returning();

    if (!updated) {
      throw new NotFoundException(`Collection ${id} not found`);
    }

    const seq = await this.sync.recordEvent(
      userId,
      'collection',
      updated.id,
      'updated',
      { name: updated.name },
    );

    const [{ cnt }] = await this.database.db
      .select({ cnt: count() })
      .from(itemCollections)
      .where(eq(itemCollections.collectionId, updated.id));

    const view = this.serializeCollection(updated, Number(cnt));
    await this.redis.publishUserEvent({
      type: 'collection.updated',
      userId,
      seq,
      payload: { action: 'updated', collection: view },
    });

    return view;
  }

  async deleteCollection(userId: string, id: string): Promise<void> {
    const [deleted] = await this.database.db
      .delete(collections)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .returning();

    if (!deleted) {
      throw new NotFoundException(`Collection ${id} not found`);
    }

    const seq = await this.sync.recordEvent(
      userId,
      'collection',
      id,
      'deleted',
      { id },
    );

    await this.redis.publishUserEvent({
      type: 'collection.updated',
      userId,
      seq,
      payload: { action: 'deleted', id },
    });
  }

  async addItemToCollection(
    userId: string,
    collectionId: string,
    itemId: string,
  ): Promise<{ added: boolean }> {
    await this.assertOwnsCollectionAndItem(userId, collectionId, itemId);
    await this.database.db
      .insert(itemCollections)
      .values({ itemId, collectionId })
      .onConflictDoNothing();
    return { added: true };
  }

  async removeItemFromCollection(
    userId: string,
    collectionId: string,
    itemId: string,
  ): Promise<void> {
    await this.assertOwnsCollectionAndItem(userId, collectionId, itemId);
    await this.database.db
      .delete(itemCollections)
      .where(
        and(
          eq(itemCollections.collectionId, collectionId),
          eq(itemCollections.itemId, itemId),
        ),
      );
  }

  async listTags(userId: string): Promise<TagView[]> {
    const rows = await this.database.db
      .select()
      .from(tags)
      .where(eq(tags.userId, userId))
      .orderBy(asc(tags.name));

    const counts = await this.database.db
      .select({ tagId: itemTags.tagId, cnt: count() })
      .from(itemTags)
      .innerJoin(tags, eq(itemTags.tagId, tags.id))
      .where(eq(tags.userId, userId))
      .groupBy(itemTags.tagId);

    const countMap = new Map(counts.map((c) => [c.tagId, Number(c.cnt)]));

    return rows.map((row) => this.serializeTag(row, countMap.get(row.id) ?? 0));
  }

  async createTag(userId: string, dto: CreateTagDto): Promise<TagView> {
    const normalized = dto.name.trim().toLowerCase();
    const existing = await this.database.db
      .select()
      .from(tags)
      .where(and(eq(tags.userId, userId), eq(tags.name, normalized)))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException(`Tag "${normalized}" already exists`);
    }

    const [created] = await this.database.db
      .insert(tags)
      .values({ userId, name: normalized })
      .returning();

    const seq = await this.sync.recordEvent(userId, 'tag', created.id, 'created', {
      name: created.name,
    });

    const view = this.serializeTag(created, 0);
    await this.redis.publishUserEvent({
      type: 'tag.updated',
      userId,
      seq,
      payload: { action: 'created', tag: view },
    });

    return view;
  }

  async deleteTag(userId: string, id: string): Promise<void> {
    const [deleted] = await this.database.db
      .delete(tags)
      .where(and(eq(tags.id, id), eq(tags.userId, userId)))
      .returning();

    if (!deleted) {
      throw new NotFoundException(`Tag ${id} not found`);
    }

    const seq = await this.sync.recordEvent(userId, 'tag', id, 'deleted', {
      id,
    });

    await this.redis.publishUserEvent({
      type: 'tag.updated',
      userId,
      seq,
      payload: { action: 'deleted', id },
    });
  }

  async addTagToItem(
    userId: string,
    tagId: string,
    itemId: string,
  ): Promise<{ added: boolean }> {
    const [[tag], [item]] = await Promise.all([
      this.database.db
        .select({ id: tags.id })
        .from(tags)
        .where(and(eq(tags.id, tagId), eq(tags.userId, userId)))
        .limit(1),
      this.database.db
        .select({ id: mediaItems.id })
        .from(mediaItems)
        .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
        .limit(1),
    ]);

    if (!tag) throw new NotFoundException(`Tag ${tagId} not found`);
    if (!item) throw new NotFoundException(`Media item ${itemId} not found`);

    await this.database.db
      .insert(itemTags)
      .values({ itemId, tagId })
      .onConflictDoNothing();
    return { added: true };
  }

  async removeTagFromItem(
    userId: string,
    tagId: string,
    itemId: string,
  ): Promise<void> {
    await this.database.db
      .delete(itemTags)
      .where(and(eq(itemTags.tagId, tagId), eq(itemTags.itemId, itemId)));
  }

  private async assertOwnsCollectionAndItem(
    userId: string,
    collectionId: string,
    itemId: string,
  ): Promise<void> {
    const [[col], [item]] = await Promise.all([
      this.database.db
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(eq(collections.id, collectionId), eq(collections.userId, userId)),
        )
        .limit(1),
      this.database.db
        .select({ id: mediaItems.id })
        .from(mediaItems)
        .where(and(eq(mediaItems.id, itemId), eq(mediaItems.userId, userId)))
        .limit(1),
    ]);
    if (!col) throw new NotFoundException(`Collection ${collectionId} not found`);
    if (!item) throw new NotFoundException(`Media item ${itemId} not found`);
  }

  private serializeCollection(
    row: CollectionRow,
    itemsCount: number,
  ): CollectionView {
    return {
      id: row.id,
      userId: row.userId,
      name: row.name,
      icon: row.icon ?? null,
      color: row.color ?? null,
      itemsCount,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private serializeTag(row: TagRow, itemsCount: number): TagView {
    return {
      id: row.id,
      userId: row.userId,
      name: row.name,
      itemsCount,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
