import { User, UserRole, Prisma } from '@prisma/client';
import prisma from '../config/database';

export interface CreateUserData {
  email: string;
  passwordHash: string;
  name: string;
  role?: UserRole;
  avatarUrl?: string;
}

export interface UserQueryOptions {
  role?: UserRole;
  isActive?: boolean;
  search?: string;
  skip?: number;
  take?: number;
  orderBy?: Prisma.UserOrderByWithRelationInput;
}

export class UserRepository {
  /**
   * Create a new user account.
   */
  async create(data: CreateUserData, tx?: Prisma.TransactionClient): Promise<User> {
    const client = tx || prisma;
    return client.user.create({
      data: {
        email: data.email.toLowerCase().trim(),
        passwordHash: data.passwordHash,
        name: data.name.trim(),
        role: data.role || UserRole.ARCHITECT,
        avatarUrl: data.avatarUrl,
      },
    });
  }

  /**
   * Find a user by UUID.
   */
  async findById(id: string, tx?: Prisma.TransactionClient): Promise<User | null> {
    const client = tx || prisma;
    return client.user.findUnique({
      where: { id },
    });
  }

  /**
   * Find a user by email address.
   */
  async findByEmail(email: string, tx?: Prisma.TransactionClient): Promise<User | null> {
    const client = tx || prisma;
    return client.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
  }

  /**
   * List users with filtering, search, pagination, and sorting.
   */
  async findMany(options: UserQueryOptions = {}, tx?: Prisma.TransactionClient): Promise<{ users: User[]; total: number }> {
    const client = tx || prisma;
    const { role, isActive, search, skip = 0, take = 20, orderBy = { createdAt: 'desc' } } = options;

    const where: Prisma.UserWhereInput = {
      ...(role && { role }),
      ...(isActive !== undefined && { isActive }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [users, total] = await Promise.all([
      client.user.findMany({
        where,
        skip,
        take,
        orderBy,
      }),
      client.user.count({ where }),
    ]);

    return { users, total };
  }

  /**
   * Update user details.
   */
  async update(id: string, data: Prisma.UserUpdateInput, tx?: Prisma.TransactionClient): Promise<User> {
    const client = tx || prisma;
    return client.user.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete a user by UUID.
   */
  async delete(id: string, tx?: Prisma.TransactionClient): Promise<User> {
    const client = tx || prisma;
    return client.user.delete({
      where: { id },
    });
  }
}

export const userRepository = new UserRepository();

