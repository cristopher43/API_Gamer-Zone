import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcryptjs from 'bcryptjs';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-expect-error
import { UpdateUserDto } from './dto/update-user.dto';

jest.mock('bcryptjs');

describe('AuthService', () => {
  let service: AuthService;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  let jwtService: JwtService;

  const mockUser = {
    id: 1,
    name: 'Test User',
    email: 'test@example.com',
    password: 'hashedPassword123',
    rol: 'user',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockUsersService = {
    findOneByEmail: jest.fn(),
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  const mockJwtService = {
    signAsync: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jwtService = module.get<JwtService>(JwtService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('onModuleInit', () => {
    it('should create default users if they do not exist', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(null);
      mockUsersService.create.mockResolvedValue(mockUser);
      (bcryptjs.hash as jest.Mock).mockResolvedValue('hashedPassword');

      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      await service.onModuleInit();

      expect(mockUsersService.findOneByEmail).toHaveBeenCalledWith(
        'admin@gamezone.com',
      );
      expect(mockUsersService.findOneByEmail).toHaveBeenCalledWith(
        'cajero@gamezone.com',
      );
      expect(mockUsersService.findOneByEmail).toHaveBeenCalledWith(
        'user@gamezone.com',
      );
      expect(mockUsersService.create).toHaveBeenCalledTimes(3);
      expect(bcryptjs.hash).toHaveBeenCalledTimes(3);
      expect(consoleSpy).toHaveBeenCalledTimes(3);

      consoleSpy.mockRestore();
    });

    it('should not create users if they already exist', async () => {
      mockUsersService.findOneByEmail.mockResolvedValue(mockUser);

      await service.onModuleInit();

      expect(mockUsersService.create).not.toHaveBeenCalled();
    });
  });

  describe('register', () => {
    it('should register a new user successfully', async () => {
      const registerDto: RegisterDto = {
        name: 'New User',
        email: 'newuser@example.com',
        password: 'password123',
      };

      mockUsersService.findOneByEmail.mockResolvedValue(null);
      (bcryptjs.hash as jest.Mock).mockResolvedValue('hashedPassword123');
      mockUsersService.create.mockResolvedValue({
        ...mockUser,
        ...registerDto,
      });

      const result = await service.register(registerDto);

      expect(mockUsersService.findOneByEmail).toHaveBeenCalledWith(
        registerDto.email,
      );
      expect(bcryptjs.hash).toHaveBeenCalledWith('password123', 10);
      expect(mockUsersService.create).toHaveBeenCalledWith({
        name: registerDto.name,
        email: registerDto.email,
        password: 'hashedPassword123',
        rol: 'user',
      });
      expect(result).toEqual({
        message: 'Usuario creado exitosamente',
      });
    });

    it('should throw BadRequestException if email already exists', async () => {
      const registerDto: RegisterDto = {
        name: 'New User',
        email: 'existing@example.com',
        password: 'password123',
      };

      mockUsersService.findOneByEmail.mockResolvedValue(mockUser);

      await expect(service.register(registerDto)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.register(registerDto)).rejects.toThrow(
        'El email ya existe',
      );
      expect(mockUsersService.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('should login successfully and return access token', async () => {
      const loginDto: LoginDto = {
        email: 'test@example.com',
        password: 'password123',
      };

      const token = 'jwt.token.here';

      mockUsersService.findOneByEmail.mockResolvedValue(mockUser);
      (bcryptjs.compare as jest.Mock).mockResolvedValue(true);
      mockJwtService.signAsync.mockResolvedValue(token);

      const result = await service.login(loginDto);

      expect(mockUsersService.findOneByEmail).toHaveBeenCalledWith(
        loginDto.email,
      );
      expect(bcryptjs.compare).toHaveBeenCalledWith(
        'password123',
        mockUser.password,
      );
      expect(mockJwtService.signAsync).toHaveBeenCalledWith({
        sub: mockUser.id,
        email: mockUser.email,
        name: mockUser.name,
        rol: mockUser.rol,
      });
      expect(result).toEqual({
        access_token: token,
        email: mockUser.email,
        name: mockUser.name,
        rol: mockUser.rol,
      });
    });

    it('should throw UnauthorizedException if email is invalid', async () => {
      const loginDto: LoginDto = {
        email: 'invalid@example.com',
        password: 'password123',
      };

      mockUsersService.findOneByEmail.mockResolvedValue(null);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.login(loginDto)).rejects.toThrow('Email inválido');
      expect(bcryptjs.compare).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedException if password is invalid', async () => {
      const loginDto: LoginDto = {
        email: 'test@example.com',
        password: 'wrongpassword',
      };

      mockUsersService.findOneByEmail.mockResolvedValue(mockUser);
      (bcryptjs.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(service.login(loginDto)).rejects.toThrow(
        'Contraseña inválida',
      );
      expect(mockJwtService.signAsync).not.toHaveBeenCalled();
    });
  });

  describe('getAllUsers', () => {
    it('should return all users', async () => {
      const users = [mockUser, { ...mockUser, id: 2, email: 'user2@test.com' }];
      mockUsersService.findAll.mockResolvedValue(users);

      const result = await service.getAllUsers();

      expect(mockUsersService.findAll).toHaveBeenCalled();
      expect(result).toEqual(users);
    });
  });

  describe('getUser', () => {
    it('should return a user by id', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);

      const result = await service.getUser(1);

      expect(mockUsersService.findOne).toHaveBeenCalledWith(1);
      expect(result).toEqual(mockUser);
    });
  });

  describe('updateUser', () => {
    it('should update user successfully', async () => {
      const updateDto: UpdateUserDto = {
        name: 'Updated Name',
      };

      const updatedUser = { ...mockUser, name: 'Updated Name' };
      mockUsersService.update.mockResolvedValue(updatedUser);

      const result = await service.updateUser(1, updateDto);

      expect(mockUsersService.update).toHaveBeenCalledWith(1, updateDto);
      expect(result).toEqual(updatedUser);
    });

    it('should hash password if provided in update', async () => {
      const updateDto: UpdateUserDto = {
        password: 'newPassword123',
      };

      (bcryptjs.hash as jest.Mock).mockResolvedValue('newHashedPassword');
      mockUsersService.update.mockResolvedValue({
        ...mockUser,
        password: 'newHashedPassword',
      });

      await service.updateUser(1, updateDto);

      expect(bcryptjs.hash).toHaveBeenCalledWith('newPassword123', 10);
      expect(mockUsersService.update).toHaveBeenCalledWith(1, {
        password: 'newHashedPassword',
      });
    });

    it('should throw BadRequestException if email is already in use by another user', async () => {
      const updateDto: UpdateUserDto = {
        email: 'existing@example.com',
      };

      const existingUser = {
        ...mockUser,
        id: 2,
        email: 'existing@example.com',
      };
      mockUsersService.findOneByEmail.mockResolvedValue(existingUser);

      await expect(service.updateUser(1, updateDto)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.updateUser(1, updateDto)).rejects.toThrow(
        'El email ya está en uso',
      );
      expect(mockUsersService.update).not.toHaveBeenCalled();
    });

    it('should allow updating email to the same user email', async () => {
      const updateDto: UpdateUserDto = {
        email: 'test@example.com',
      };

      mockUsersService.findOneByEmail.mockResolvedValue(mockUser);
      mockUsersService.update.mockResolvedValue(mockUser);

      await service.updateUser(1, updateDto);

      expect(mockUsersService.update).toHaveBeenCalledWith(1, updateDto);
    });
  });

  describe('deleteUser', () => {
    it('should delete a regular user successfully', async () => {
      mockUsersService.findOne.mockResolvedValue(mockUser);
      mockUsersService.remove.mockResolvedValue(undefined);

      const result = await service.deleteUser(1);

      expect(mockUsersService.findOne).toHaveBeenCalledWith(1);
      expect(mockUsersService.remove).toHaveBeenCalledWith(1);
      expect(result).toEqual({ message: 'Usuario eliminado exitosamente' });
    });

    it('should delete an admin if there are multiple admins', async () => {
      const adminUser = { ...mockUser, rol: 'admin' };
      const users = [
        adminUser,
        { ...mockUser, id: 2, rol: 'admin' },
        { ...mockUser, id: 3, rol: 'user' },
      ];

      mockUsersService.findOne.mockResolvedValue(adminUser);
      mockUsersService.findAll.mockResolvedValue(users);
      mockUsersService.remove.mockResolvedValue(undefined);

      const result = await service.deleteUser(1);

      expect(mockUsersService.findAll).toHaveBeenCalled();
      expect(mockUsersService.remove).toHaveBeenCalledWith(1);
      expect(result).toEqual({ message: 'Usuario eliminado exitosamente' });
    });

    it('should throw BadRequestException when trying to delete the last admin', async () => {
      const adminUser = { ...mockUser, rol: 'admin' };
      const users = [adminUser, { ...mockUser, id: 2, rol: 'user' }];

      mockUsersService.findOne.mockResolvedValue(adminUser);
      mockUsersService.findAll.mockResolvedValue(users);

      await expect(service.deleteUser(1)).rejects.toThrow(BadRequestException);
      await expect(service.deleteUser(1)).rejects.toThrow(
        'No puedes eliminar el último administrador',
      );
      expect(mockUsersService.remove).not.toHaveBeenCalled();
    });
  });
});
