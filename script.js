// 应用数据管理类
class AppDataManager {
    constructor() {
        this.initData();
    }
    
    // 初始化数据结构
    initData() {
        const defaultData = {
            users: [],
            files: [],
            folders: [],
            inviteCodes: [],
            logs: [],
            backups: [],
            settings: {
                maxFileSize: 50 * 1024 * 1024, // 50MB
                allowedFileTypes: ['*']
            }
        };
        
        // 检查是否已有数据，没有则初始化
        if (!localStorage.getItem('appData')) {
            localStorage.setItem('appData', JSON.stringify(defaultData));
        }
    }
    
    // 获取所有数据
    getAllData() {
        return JSON.parse(localStorage.getItem('appData'));
    }
    
    // 保存所有数据
    saveData(data) {
        localStorage.setItem('appData', JSON.stringify(data));
    }
    
    // 获取指定类型的数据
    getData(type) {
        const data = this.getAllData();
        return data[type] || [];
    }
    
    // 保存指定类型的数据
    saveDataType(type, items) {
        const data = this.getAllData();
        data[type] = items;
        this.saveData(data);
    }
    
    // 添加数据项
    addItem(type, item) {
        const items = this.getData(type);
        items.push(item);
        this.saveDataType(type, items);
    }
    
    // 更新数据项
    updateItem(type, id, updates) {
        const items = this.getData(type);
        const index = items.findIndex(item => item.id === id);
        if (index !== -1) {
            items[index] = { ...items[index], ...updates };
            this.saveDataType(type, items);
            return true;
        }
        return false;
    }
    
    // 删除数据项
    deleteItem(type, id) {
        const items = this.getData(type);
        const filtered = items.filter(item => item.id !== id);
        this.saveDataType(type, filtered);
    }
    
    // 生成唯一ID
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }
    
    // 记录操作日志
    addLog(action, username) {
        const log = {
            id: this.generateId(),
            action,
            username,
            timestamp: new Date().toISOString()
        };
        this.addItem('logs', log);
    }
}

// MD5加密函数
function md5(input) {
    // 简化的MD5实现（实际项目中应使用更安全的加密库）
    const crypto = window.crypto || window.msCrypto;
    if (crypto && crypto.subtle && crypto.subtle.digest) {
        const encoder = new TextEncoder();
        const data = encoder.encode(input);
        return crypto.subtle.digest('MD5', data).then(hash => {
            return Array.from(new Uint8Array(hash))
                .map(b => b.toString(16).padStart(2, '0'))
                .join('');
        });
    } else {
        // 降级方案：使用简单的哈希函数（仅用于演示）
        let hash = 0;
        for (let i = 0; i < input.length; i++) {
            const char = input.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return Promise.resolve(Math.abs(hash).toString(16).padStart(32, '0'));
    }
}

// 加密工具类
class CryptoUtil {
    // MD5密码加密
    static async encryptPassword(password) {
        return await md5(password);
    }
    
    // 验证密码
    static async verifyPassword(input, encrypted) {
        return await this.encryptPassword(input) === encrypted;
    }
}

// 邀请码管理类
class InviteCodeManager {
    constructor(dataManager) {
        this.dataManager = dataManager;
    }
    
    // 根据日期生成邀请码
    async generateCodeByDate(date = new Date()) {
        // 获取年份后两位、月份、日期
        const year2 = date.getFullYear() % 100;
        const month = date.getMonth() + 1;
        const day = date.getDate();
        
        // 计算：年份后两位 * 月 * 日
        const calcResult = year2 * month * day;
        
        // 转换为16进制字符串
        const hexString = calcResult.toString(16).toUpperCase();
        
        // 计算MD5哈希值
        const md5Hash = await md5(hexString);
        
        // 取前8位作为邀请码
        return md5Hash.substring(0, 8);
    }
    
    // 验证邀请码
    async verifyCode(code) {
        // 生成今日邀请码进行比对
        const todayCode = await this.generateCodeByDate();
        
        if (code.toLowerCase() === todayCode.toLowerCase()) {
            return { valid: true, message: '邀请码验证成功' };
        } else {
            return { valid: false, message: '邀请码无效或已过期' };
        }
    }
    
    // 获取今日邀请码
    async getTodayCode() {
        return await this.generateCodeByDate();
    }
}

// 文件管理类
class FileManager {
    constructor(dataManager) {
        this.dataManager = dataManager;
        this.inviteCodeManager = new InviteCodeManager(dataManager);
    }
    
    // 从GitHub下载并解压7z文件
    async getFilesFromServer() {
        try {
            // 下载7z文件
            const sevenZipUrl = 'https://github.com/SWEEP-office/COLID-Eg-Achive/blob/main/File.7z?raw=true';
            const response = await fetch(sevenZipUrl);
            const blob = await response.blob();
            const arrayBuffer = await blob.arrayBuffer();
            
            // 获取当日邀请码作为密码
            const password = await this.inviteCodeManager.getTodayCode();
            
            // 解压7z文件（使用sevenzip-min库）
            const files = await this.extract7zFile(arrayBuffer, password);
            
            return files;
        } catch (error) {
            console.error('获取文件列表失败:', error);
            return [];
        }
    }
    
    // 解压7z文件
    async extract7zFile(arrayBuffer, password) {
        return new Promise((resolve, reject) => {
            try {
                // 使用sevenzip-min库解压
                const sevenZip = new SevenZip(arrayBuffer);
                sevenZip.extract({ password }, (error, files) => {
                    if (error) {
                        reject(new Error('解压失败：密码错误或文件损坏'));
                        return;
                    }
                    
                    const extractedFiles = files.map(file => ({
                        id: file.name,
                        name: file.name,
                        type: this.getFileType(file.name),
                        size: file.size,
                        content: file.data, // 文件内容（ArrayBuffer）
                        uploadedAt: new Date().toISOString()
                    }));
                    
                    resolve(extractedFiles);
                });
            } catch (error) {
                reject(error);
            }
        });
    }
    
    // 获取文件类型
    getFileType(filename) {
        const ext = filename.split('.').pop().toLowerCase();
        const mimeTypes = {
            'txt': 'text/plain',
            'md': 'text/markdown',
            'json': 'application/json',
            'pdf': 'application/pdf',
            'jpg': 'image/jpeg',
            'jpeg': 'image/jpeg',
            'png': 'image/png',
            'gif': 'image/gif',
            'html': 'text/html',
            'css': 'text/css',
            'js': 'application/javascript'
        };
        return mimeTypes[ext] || 'application/octet-stream';
    }
    
    // 下载文件
    downloadFile(fileId) {
        // 查找文件
        const file = this.currentFiles.find(f => f.id === fileId);
        if (!file) {
            throw new Error('文件不存在');
        }
        
        // 创建Blob并下载
        const blob = new Blob([file.content], { type: file.type });
        const url = URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = url;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // 释放URL
        URL.revokeObjectURL(url);
    }
    
    // 搜索文件
    searchFiles(query, files) {
        if (!query) {
            return files;
        }
        
        const lowerQuery = query.toLowerCase();
        return files.filter(file => 
            file.name.toLowerCase().includes(lowerQuery)
        );
    }
    
    // 检查文件是否为README.md
    isReadmeFile(file) {
        return file.name.toLowerCase() === 'readme.md';
    }
    
    // 获取README.md文件
    getReadmeFile(files) {
        return files.find(file => this.isReadmeFile(file));
    }
    
    // 保存当前文件列表
    setCurrentFiles(files) {
        this.currentFiles = files;
    }
}

// 主应用类
class COLIDApp {
    constructor() {
        this.dataManager = new AppDataManager();
        this.cryptoUtil = CryptoUtil;
        this.inviteCodeManager = new InviteCodeManager(this.dataManager);
        this.fileManager = new FileManager(this.dataManager);
        
        this.currentUser = null;
        this.isAdmin = false;
        
        this.initEventListeners();
        this.checkLoginStatus();
    }
    
    // 初始化事件监听器
    initEventListeners() {
        // 认证标签切换
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.switchAuthTab(e.target.dataset.tab);
            });
        });
        
        // 登录按钮
        const loginBtn = document.getElementById('login-btn');
        if (loginBtn) {
            loginBtn.addEventListener('click', () => {
                this.login();
            });
        }
        
        // 游客登录按钮
        const guestBtn = document.getElementById('guest-btn');
        if (guestBtn) {
            guestBtn.addEventListener('click', () => {
                this.guestLogin();
            });
        }
        
        // 退出登录按钮
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => {
                this.logout();
            });
        }
        
        // 导航按钮
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                await this.switchSection(e.target.dataset.section);
            });
        });
        
        // 移除了文件上传和文件夹创建功能
        
        // 文件搜索
        const searchBtn = document.getElementById('search-btn');
        if (searchBtn) {
            searchBtn.addEventListener('click', () => {
                this.searchFiles();
            });
        }
        
        // 生成邀请码
        const generateInviteBtn = document.getElementById('generate-invite-btn');
        if (generateInviteBtn) {
            generateInviteBtn.addEventListener('click', () => {
                this.generateInviteCode();
            });
        }
        
        // 验证邀请码
        const verifyBtn = document.getElementById('verify-btn');
        if (verifyBtn) {
            verifyBtn.addEventListener('click', () => {
                this.verifyInviteCode();
            });
        }
        
        // 修改密码
        const changePasswordBtn = document.getElementById('change-password-btn');
        if (changePasswordBtn) {
            changePasswordBtn.addEventListener('click', () => {
                this.changePassword();
            });
        }
        
        // 创建备份
        const createBackupBtn = document.getElementById('create-backup-btn');
        if (createBackupBtn) {
            createBackupBtn.addEventListener('click', () => {
                this.createBackup();
            });
        }
        
        // 下载备份
        const downloadBackupBtn = document.getElementById('download-backup-btn');
        if (downloadBackupBtn) {
            downloadBackupBtn.addEventListener('click', () => {
                this.downloadBackup();
            });
        }
        
        // 恢复数据
        const restoreBtn = document.getElementById('restore-btn');
        if (restoreBtn) {
            restoreBtn.addEventListener('click', () => {
                this.restoreData();
            });
        }
    }
    
    // 切换认证标签
    switchAuthTab(tab) {
        // 隐藏所有表单
        document.querySelectorAll('.auth-form').forEach(form => {
            form.classList.remove('active');
        });
        
        // 移除所有按钮激活状态
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // 显示当前表单
        document.getElementById(`${tab}-form`).classList.add('active');
        document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
        
        // 清空错误消息
        document.getElementById(`${tab}-error`).textContent = '';
    }
    
    // 切换主内容区域
    async switchSection(section) {
        // 隐藏所有区域
        document.querySelectorAll('.section').forEach(sec => {
            sec.classList.remove('active');
        });
        
        // 移除所有按钮激活状态
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // 显示当前区域
        document.getElementById(`${section}-section`).classList.add('active');
        document.querySelector(`[data-section="${section}"]`).classList.add('active');
        
        // 加载对应区域数据
        await this.loadSectionData(section);
    }
    
    // 加载区域数据
    async loadSectionData(section) {
        switch (section) {
            case 'files':
                await this.renderFileList();
                break;
            case 'invite-codes':
                await this.renderInviteCodes();
                break;
            case 'user-settings':
                this.renderUserSettings();
                break;
            case 'backup':
                this.renderBackupList();
                break;
        }
    }
    
    // 从GitHub仓库读取user.conf文件
    async readUsersFromFile() {
        try {
            const userConfUrl = 'https://raw.githubusercontent.com/SWEEP-office/COLID-Eg-Achive/main/user.conf';
            const response = await fetch(userConfUrl);
            const content = await response.text();
            const users = [];
            
            // 解析user.conf格式：username:md5_password:role
            content.split('\n').forEach(line => {
                const parts = line.trim().split(':');
                if (parts.length === 3) {
                    users.push({
                        id: parts[0],
                        username: parts[0],
                        password: parts[1],
                        role: parts[2],
                        createdAt: new Date().toISOString()
                    });
                }
            });
            
            return users;
        } catch (error) {
            console.error('读取user.conf失败:', error);
            return [];
        }
    }
    
    // 登录功能
    async login() {
        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value;
        const errorElement = document.getElementById('login-error');
        
        // 验证输入
        if (!username || !password) {
            errorElement.textContent = '请填写用户名和密码';
            return;
        }
        
        // 从user.txt读取用户
        const users = await this.readUsersFromFile();
        const user = users.find(u => u.username === username);
        
        if (!user) {
            errorElement.textContent = '用户名或密码错误';
            return;
        }
        
        // 验证密码
        const isValid = await this.cryptoUtil.verifyPassword(password, user.password);
        if (!isValid) {
            errorElement.textContent = '用户名或密码错误';
            return;
        }
        
        // 登录成功
        this.loginUser(user);
    }
    
    // 游客登录（使用邀请码）
    async guestLogin() {
        const inviteCode = document.getElementById('guest-invite-code').value.trim();
        const errorElement = document.getElementById('guest-error');
        
        if (!inviteCode) {
            errorElement.textContent = '请输入邀请码';
            return;
        }
        
        // 验证邀请码
        const result = await this.inviteCodeManager.verifyCode(inviteCode);
        if (!result.valid) {
            errorElement.textContent = result.message;
            return;
        }
        
        // 创建游客用户
        const guestUser = {
            id: 'guest',
            username: 'guest',
            role: 'guest',
            createdAt: new Date().toISOString()
        };
        
        // 登录游客用户
        this.loginUser(guestUser);
    }
    
    // 用户登录处理
    loginUser(user) {
        this.currentUser = user;
        this.isAdmin = user.role === 'admin';
        
        // 保存登录状态
        localStorage.setItem('currentUser', JSON.stringify(user));
        
        // 记录登录日志
        this.dataManager.addLog('用户登录', user.username);
        
        // 跳转到对应角色的主页面
        window.location.href = user.role === 'admin' ? 'admin.html' : 'index.html';
    }
    
    // 退出登录
    logout() {
        if (this.currentUser) {
            this.dataManager.addLog('用户退出', this.currentUser.username);
        }
        
        // 清除登录状态
        localStorage.removeItem('currentUser');
        this.currentUser = null;
        this.isAdmin = false;
        
        // 跳转到登录页面
        window.location.href = 'login.html';
    }
    
    // 检查登录状态
    checkLoginStatus() {
        const savedUser = localStorage.getItem('currentUser');
        if (savedUser) {
            const user = JSON.parse(savedUser);
            this.currentUser = user;
            this.isAdmin = user.role === 'admin';
            
            // 更新当前用户显示
            const currentUserElement = document.getElementById('current-user');
            if (currentUserElement) {
                currentUserElement.textContent = `当前用户: ${this.currentUser.username} (${this.currentUser.role})`;
            }
            
            // 显示/隐藏管理员功能
            const adminUploadElement = document.getElementById('admin-upload');
            if (adminUploadElement) {
                if (this.isAdmin) {
                    adminUploadElement.style.display = 'block';
                } else {
                    adminUploadElement.style.display = 'none';
                }
            }
            
            // 加载默认区域数据
            this.loadSectionData('files');
        }
    }
    
    // 显示登录/注册界面
    showAuthInterface() {
        // 在多页面架构中不再需要，因为登录界面是独立的页面
    }
    
    // 显示主应用界面
    showMainInterface() {
        // 在多页面架构中不再需要，因为主界面是独立的页面
    }
    
    // 移除了文件上传功能
    
    // 搜索文件
    searchFiles() {
        const query = document.getElementById('file-search').value.trim();
        const files = this.fileManager.searchFiles(query);
        this.renderFileList(files);
    }
    
    // 显示README.md文件内容
    displayReadme() {
        const readmeFile = this.fileManager.getReadmeFile();
        const readmeContainer = document.getElementById('readme-container');
        const readmeContent = document.getElementById('readme-content');
        
        if (readmeFile) {
            readmeContainer.style.display = 'block';
            // 简单的markdown解析（只处理基本的标题和段落）
            const content = atob(readmeFile.content.split(',')[1]);
            const parsedContent = content
                .replace(/^# (.*$)/gm, '<h3>$1</h3>')
                .replace(/^## (.*$)/gm, '<h4>$1</h4>')
                .replace(/^### (.*$)/gm, '<h5>$1</h5>')
                .replace(/^(?!#)(.*$)/gm, '<p>$1</p>')
                .replace(/\n/g, '\n<br>');
            readmeContent.innerHTML = parsedContent;
        } else {
            readmeContainer.style.display = 'none';
        }
    }
    
    // 渲染文件列表
    async renderFileList(files = null) {
        const fileList = document.getElementById('file-list');
        const noFiles = document.getElementById('no-files');
        
        if (!files) {
            files = await this.fileManager.getFilesFromServer();
            // 保存当前文件列表，供下载时使用
            this.fileManager.setCurrentFiles(files);
        }
        
        if (files.length === 0) {
            fileList.innerHTML = '';
            noFiles.style.display = 'block';
            return;
        }
        
        noFiles.style.display = 'none';
        
        // 渲染文件
        const filesHtml = files.map(file => `
            <div class="file-item">
                <h4>${file.name}</h4>
                <div class="file-meta">
                    <p>类型: ${file.type || '未知'}</p>
                    <p>大小: ${(file.size / 1024).toFixed(2)} KB</p>
                    <p>上传时间: ${new Date(file.uploadedAt).toLocaleString()}</p>
                </div>
                <div class="file-actions">
                    <button class="btn btn-primary" onclick="app.fileManager.downloadFile('${file.id}')">下载</button>
                </div>
            </div>
        `).join('');
        
        fileList.innerHTML = filesHtml;
        
        // 显示README.md
        await this.displayReadme(files);
    }
    
    // 显示README.md文件内容
    async displayReadme(files = null) {
        const readmeContainer = document.getElementById('readme-container');
        const readmeContent = document.getElementById('readme-content');
        
        if (!files) {
            files = await this.fileManager.getFilesFromServer();
        }
        
        const readmeFile = this.fileManager.getReadmeFile(files);
        
        if (readmeFile) {
            readmeContainer.style.display = 'block';
            try {
                // 将ArrayBuffer转换为文本
                const decoder = new TextDecoder('utf-8');
                const content = decoder.decode(readmeFile.content);
                
                // 简单的markdown解析（只处理基本的标题和段落）
                const parsedContent = content
                    .replace(/^# (.*$)/gm, '<h3>$1</h3>')
                    .replace(/^## (.*$)/gm, '<h4>$1</h4>')
                    .replace(/^### (.*$)/gm, '<h5>$1</h5>')
                    .replace(/^(?!#)(.*$)/gm, '<p>$1</p>')
                    .replace(/\n/g, '\n<br>');
                readmeContent.innerHTML = parsedContent;
            } catch (error) {
                console.error('读取README.md失败:', error);
                readmeContent.innerHTML = '<p>无法加载README.md内容</p>';
            }
        } else {
            readmeContainer.style.display = 'none';
        }
    }
    
    // 移除了文件删除功能
    
    // 移除了文件夹操作功能
    
    // 生成邀请码
    generateInviteCode() {
        if (!this.isAdmin) {
            alert('只有管理员可以生成邀请码');
            return;
        }
        
        const code = this.inviteCodeManager.generateTodayCode(this.currentUser.username);
        this.renderInviteCodes();
        alert(`今日邀请码已生成: ${code}`);
    }
    
    // 验证邀请码
    verifyInviteCode() {
        const codeInput = document.getElementById('verify-code');
        const errorElement = document.getElementById('verify-error');
        const code = codeInput.value.trim();
        
        if (!code) {
            errorElement.textContent = '请输入邀请码';
            return;
        }
        
        const result = this.inviteCodeManager.verifyCode(code);
        if (result.valid) {
            this.inviteCodeManager.markAsUsed(result.code.id, this.currentUser.username);
            errorElement.textContent = '邀请码验证成功！';
            errorElement.style.color = '#28a745'; // 绿色
            codeInput.value = '';
            this.renderInviteCodes();
        } else {
            errorElement.textContent = result.message;
        }
    }
    
    // 渲染邀请码管理界面
    async renderInviteCodes() {
        // 更新今日邀请码
        const todayCodeDisplay = document.getElementById('today-invite-code');
        const historyList = document.getElementById('invite-history-list');
        
        if (this.isAdmin) {
            // 管理员可以查看今日邀请码
            const todayCode = await this.inviteCodeManager.getTodayCode();
            todayCodeDisplay.textContent = `今日邀请码: ${todayCode}`;
            
            // 生成算法说明
            const now = new Date();
            const year2 = now.getFullYear() % 100;
            const month = now.getMonth() + 1;
            const day = now.getDate();
            const calcResult = year2 * month * day;
            const hexString = calcResult.toString(16).toUpperCase();
            
            historyList.innerHTML = `
                <div class="history-item">
                    <div class="date">邀请码生成规则</div>
                    <div class="code">计算公式: 年份后两位 × 月 × 日</div>
                    <div class="status">
                        示例: ${year2} × ${month} × ${day} = ${calcResult} → 16进制: ${hexString} → MD5前8位: ${todayCode}
                    </div>
                </div>
            `;
        } else {
            // 非管理员看不到邀请码内容
            todayCodeDisplay.textContent = '仅管理员可查看邀请码';
            historyList.innerHTML = '<p class="empty-message">仅管理员可查看邀请码信息</p>';
        }
    }
    
    // 渲染用户设置界面
    renderUserSettings() {
        // 更新用户信息
        document.getElementById('user-username').textContent = this.currentUser.username;
        document.getElementById('user-role').textContent = this.currentUser.role;
        document.getElementById('user-created').textContent = new Date(this.currentUser.createdAt).toLocaleString();
        
        // 显示/隐藏操作日志（仅管理员可见）
        const adminLogs = document.getElementById('admin-logs');
        if (this.isAdmin) {
            adminLogs.style.display = 'block';
            // 渲染操作日志
            const logs = this.dataManager.getData('logs').reverse();
            const logsList = document.getElementById('logs-list');
            
            logsList.innerHTML = logs.map(log => `
                <div class="log-item">
                    <span class="time">${new Date(log.timestamp).toLocaleString()}</span>
                    <span class="action">${log.action} - ${log.username}</span>
                </div>
            `).join('');
        } else {
            adminLogs.style.display = 'none';
        }
    }
    
    // 修改密码
    changePassword() {
        const oldPassword = document.getElementById('old-password').value;
        const newPassword = document.getElementById('new-password').value;
        const confirmPassword = document.getElementById('confirm-new-password').value;
        const errorElement = document.getElementById('password-error');
        
        // 验证输入
        if (!oldPassword || !newPassword || !confirmPassword) {
            errorElement.textContent = '请填写所有字段';
            return;
        }
        
        if (newPassword !== confirmPassword) {
            errorElement.textContent = '两次输入的新密码不一致';
            return;
        }
        
        // 验证旧密码
        if (this.cryptoUtil.encryptPassword(oldPassword) !== this.currentUser.password) {
            errorElement.textContent = '原密码错误';
            return;
        }
        
        // 更新密码
        const encryptedNewPassword = this.cryptoUtil.encryptPassword(newPassword);
        this.dataManager.updateItem('users', this.currentUser.id, {
            password: encryptedNewPassword
        });
        
        // 更新当前用户信息
        this.currentUser.password = encryptedNewPassword;
        localStorage.setItem('currentUser', JSON.stringify(this.currentUser));
        
        // 记录日志
        this.dataManager.addLog('修改密码', this.currentUser.username);
        
        // 清空表单
        document.getElementById('old-password').value = '';
        document.getElementById('new-password').value = '';
        document.getElementById('confirm-new-password').value = '';
        
        alert('密码修改成功！');
    }
    
    // 创建备份
    createBackup() {
        const data = this.dataManager.getAllData();
        const backup = {
            id: this.dataManager.generateId(),
            timestamp: new Date().toISOString(),
            data,
            createdBy: this.currentUser.username
        };
        
        // 保存备份到localStorage
        const backups = this.dataManager.getData('backups');
        backups.push(backup);
        this.dataManager.saveDataType('backups', backups);
        
        // 记录日志
        this.dataManager.addLog('创建数据备份', this.currentUser.username);
        
        this.renderBackupList();
        alert('数据备份创建成功！');
    }
    
    // 下载备份
    downloadBackup() {
        const backups = this.dataManager.getData('backups');
        if (backups.length === 0) {
            alert('暂无备份数据');
            return;
        }
        
        // 使用最新的备份
        const latestBackup = backups[backups.length - 1];
        const dataStr = JSON.stringify(latestBackup, null, 2);
        const dataBlob = new Blob([dataStr], { type: 'application/json' });
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(dataBlob);
        link.download = `colid-backup-${new Date(latestBackup.timestamp).toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        // 记录日志
        this.dataManager.addLog('下载数据备份', this.currentUser.username);
    }
    
    // 恢复数据
    restoreData() {
        const fileInput = document.getElementById('restore-file');
        const file = fileInput.files[0];
        const errorElement = document.getElementById('restore-error');
        
        if (!file) {
            errorElement.textContent = '请选择备份文件';
            return;
        }
        
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const backup = JSON.parse(e.target.result);
                
                if (!backup.data || !backup.timestamp) {
                    throw new Error('无效的备份文件格式');
                }
                
                if (confirm('确定要恢复数据吗？这将覆盖当前所有数据！')) {
                    // 恢复数据
                    this.dataManager.saveData(backup.data);
                    
                    // 记录日志
                    this.dataManager.addLog('恢复数据备份', this.currentUser.username);
                    
                    // 刷新界面
                    location.reload();
                }
            } catch (error) {
                errorElement.textContent = `恢复失败: ${error.message}`;
            }
        };
        
        reader.readAsText(file);
    }
    
    // 渲染备份列表
    renderBackupList() {
        const backups = this.dataManager.getData('backups').reverse();
        const backupList = document.getElementById('backup-list');
        
        backupList.innerHTML = backups.map(backup => {
            const dataSize = new Blob([JSON.stringify(backup.data)]).size / 1024;
            return `
                <div class="backup-item">
                    <div class="backup-date">${new Date(backup.timestamp).toLocaleString()}</div>
                    <div class="backup-size">大小: ${dataSize.toFixed(2)} KB</div>
                    <div class="backup-actions">
                        <button class="btn btn-primary" onclick="app.restoreFromBackup('${backup.id}')">恢复</button>
                        <button class="btn btn-danger" onclick="app.deleteBackup('${backup.id}')">删除</button>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    // 从指定备份恢复
    restoreFromBackup(backupId) {
        const backups = this.dataManager.getData('backups');
        const backup = backups.find(b => b.id === backupId);
        
        if (backup && confirm('确定要从该备份恢复数据吗？这将覆盖当前所有数据！')) {
            this.dataManager.saveData(backup.data);
            this.dataManager.addLog('从指定备份恢复数据', this.currentUser.username);
            location.reload();
        }
    }
    
    // 删除备份
    deleteBackup(backupId) {
        if (confirm('确定要删除这个备份吗？')) {
            this.dataManager.deleteItem('backups', backupId);
            this.dataManager.addLog('删除备份数据', this.currentUser.username);
            this.renderBackupList();
        }
    }
}

// 初始化应用
let app;
window.addEventListener('DOMContentLoaded', () => {
    app = new COLIDApp();
});

// 页面加载时检查登录状态
window.addEventListener('load', () => {
    // 获取当前页面文件名
    const currentPage = window.location.pathname.split('/').pop();
    
    // 检查登录状态
    const savedUser = localStorage.getItem('currentUser');
    
    // 如果是登录页面且已登录，则跳转到对应角色的主页面
    if (currentPage === 'login.html' && savedUser) {
        const user = JSON.parse(savedUser);
        window.location.href = user.role === 'admin' ? 'admin.html' : 'index.html';
    }
    
    // 如果是主页面或管理员页面但未登录，则跳转到登录页面
    if ((currentPage === 'index.html' || currentPage === 'admin.html') && !savedUser) {
        window.location.href = 'login.html';
    }
    
    // 如果是管理员页面但角色不是管理员，则跳转到普通用户页面
    if (currentPage === 'admin.html' && savedUser) {
        const user = JSON.parse(savedUser);
        if (user.role !== 'admin') {
            window.location.href = 'index.html';
        }
    }
});