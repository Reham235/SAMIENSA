# DOCTOR SALON - Developer Guide

## Project Structure

The application follows a modular architecture with clear separation of concerns:

### Backend (Electron Main Process)
- **main.js**: Application entry point, window management, IPC handlers
- **preload.js**: Secure IPC bridge between main and renderer
- **database/db.js**: SQLite database wrapper with helper functions
- **src/services/**: Business logic services
  - `settingsService.js`: App settings management
  - `backupService.js`: Automated backup system
  - `printerService.js`: Thermal printer integration

### Frontend (React Renderer Process)
- **src/main.jsx**: React entry point
- **src/App.jsx**: Main application component with routing
- **src/components/**: Reusable UI components
- **src/pages/**: Application pages (Dashboard, Invoice, etc.)
- **src/styles/**: Global CSS and theme
- **locales/**: i18n translations (ar, en)

## Database Schema

See `database/schema.sql` for the complete schema. Key tables:
- **customers**: Customer information and stats
- **services**: Haircut services by category
- **drinks**: Café menu items
- **products**: Retail products with inventory
- **invoices**: Sales transactions
- **invoice_items**: Line items for each invoice
- **appointments**: Scheduled appointments
- **queue**: Walk-in customer queue
- **settings**: Key-value configuration

## Development Workflow

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Development Server
```bash
npm start
# This runs both Vite dev server (port 3000) and Electron
```

### 3. Build for Production
```bash
npm run build:win
# Creates installer in dist/ folder
```

## Key Technologies

- **Electron 28**: Desktop app framework
- **React 18**: UI library
- **Ant Design 5**: UI components (dark theme)
- **Better-SQLite3**: Synchronous SQLite database
- **i18next**: Internationalization (Arabic/English RTL/LTR)
- **Tailwind CSS**: Utility-first styling
- **Vite**: Fast build tool

## IPC Communication

All main process functions are exposed via `contextBridge` in preload.js:

```javascript
// In renderer (React):
const result = await window.electronAPI.db.query('SELECT * FROM customers');
const settings = await window.electronAPI.settings.getAll();
await window.electronAPI.printer.print(invoiceData);
```

## Adding New Features

### 1. Add a new page
1. Create component in `src/pages/YourPage/YourPage.jsx`
2. Add route in `src/App.jsx`
3. Add menu item in `src/components/Layout.jsx`
4. Add translations in `locales/ar/translation.json` and `locales/en/translation.json`

### 2. Add database table
1. Add CREATE TABLE statement in `database/schema.sql`
2. Create migration if db already exists
3. Add CRUD functions if needed

### 3. Add IPC handler
1. Add handler in `main.js`: `ipcMain.handle('your:action', ...)`
2. Expose in `preload.js`: Add to `contextBridge.exposeInMainWorld`
3. Use in React: `window.electronAPI.your.action()`

## Styling Guidelines

- Use existing color variables from theme
- Touch-friendly: minimum 60x60px buttons
- Support RTL for Arabic
- Use `card` and `card-touch` classes for consistency
- Ant Design components inherit dark theme

## Testing

### Manual Testing Checklist
- [ ] Database initialization
- [ ] Add/edit/delete for all entities
- [ ] Arabic/English switching
- [ ] RTL/LTR layout
- [ ] Printer connection and test print
- [ ] Backup creation and restore
- [ ] Settings persistence
- [ ] Invoice calculation
- [ ] Stock updates

### Test with Sample Data
Run these queries to populate test data:
```sql
-- See database/schema.sql for sample inserts
```

## Common Issues

### Build errors with better-sqlite3
Install Visual Studio Build Tools:
```powershell
npm install --global windows-build-tools
```

### Printer not found
- Check USB connection
- Install printer drivers
- Test from Windows printer settings
- Verify printer name in settings matches exactly

### Arabic text rendering
- Ensure Cairo/Tajawal fonts are loaded
- Check `dir="rtl"` is set correctly
- For thermal printing, may need image-based rendering

## Code Style

- ES6+ syntax
- Functional React components with hooks
- Async/await for IPC calls
- Try-catch error handling
- Toast notifications for user feedback
- Loading states for async operations

## Security

- `contextIsolation: true` (enabled)
- `nodeIntegration: false` (disabled)
- IPC through secure contextBridge only
- SQL prepared statements (prevent injection)
- Validate all user inputs

## Performance

- Lazy load React components
- Pagination for large lists
- Database indexes on frequently queried columns
- WAL mode for SQLite concurrency
- Debounce search inputs

## Next Steps

1. Complete Invoice system with full functionality
2. Implement Queue management
3. Build Appointments calendar
4. Create comprehensive Reports
5. Add advanced features (loyalty program, SMS, etc.)

## Contact

For questions or issues, contact: Khaled
