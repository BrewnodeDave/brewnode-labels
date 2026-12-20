import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  window.localStorage.clear();
});

test('orders completed batches newest first and maps the selected batch onto the label', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      batches: [
        {
          _id: 'batch-1',
          name: 'Batch',
          status: 'Completed',
          bottlingDate: Date.UTC(2026, 0, 9),
          measuredAbv: 6.4,
          recipe: {
            name: 'Midnight Orchard',
            style: { name: 'Oatmeal Stout' },
            abv: 6.1,
            original_gravity: { unit: 'sg', value: 1.0485 },
            final_gravity: { unit: 'sg', value: 1.007 },
            ingredients: {
              fermentable_additions: [
                { name: 'Chocolate Malt', type: 'grain', amount: { value: 0.3, unit: 'kg' } },
                { name: 'Lactose', type: 'sugar', amount: { value: 0.2, unit: 'kg' } },
              ],
              hop_additions: [
                { name: 'Fuggle', amount: { value: 25, unit: 'g' } },
              ],
              yeast_additions: [{ name: 'LalBrew Belle Saison' }],
              water_additions: [
                {
                  name: 'Grodziskie water',
                  calcium: { value: 14, unit: 'ppm' },
                  magnesium: { value: 3, unit: 'ppm' },
                  chloride: { value: 4, unit: 'ppm' },
                },
              ],
            },
          },
        },
        {
          _id: 'batch-2',
          name: 'Cedar Ember',
          status: 'Completed',
          bottlingDate: Date.UTC(2026, 1, 3),
          measuredAbv: 7.1,
          measuredOg: 1.066,
          measuredFg: 1.014,
          batchFermentables: [
            { name: 'Pale Ale Malt', type: 'Grain', amount: 5.65 },
          ],
          batchFermentablesLocal: [
            { name: 'Wheat Malt', type: 'Grain', amount: 0.5 },
          ],
          batchHops: [{ name: 'Cascade', amount: 20 }],
          recipe: {
            style: { name: 'Robust Porter' },
            og: 1.064,
            fg: 1.012,
            abv: 7,
            fermentables: [
              { name: 'Pale Ale Malt', type: 'Grain', amount: 5.31 },
              { name: 'Wheat Malt', type: 'Grain', amount: 0.5 },
            ],
            data: {
              yeast: { name: 'SafAle US-05' },
            },
            hops: [{ name: 'Cascade', amount: 15 }],
            water: {
              target: {
                name: 'Hoppy',
                calcium: 110,
                magnesium: 18,
                sodium: 16,
                chloride: 50,
                sulfate: 275,
                bicarbonate: 33,
              },
              mashPh: 5.14,
            },
          },
        },
      ],
    }),
  });

  try {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Brewlabel' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /brewnode\.co\.uk/i })).toHaveAttribute(
      'href',
      'https://brewnode.co.uk/',
    );
    await screen.findByPlaceholderText('Your Brewfather user ID');
    const preview = within(screen.getByRole('region', { name: 'Your label' }));
    expect(preview.queryByText('BREWNODE')).not.toBeInTheDocument();
    expect(screen.getByText(/Brewfather Premium account is required/i)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Your Brewfather user ID'), {
      target: { value: 'user-id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Paste your API key'), {
      target: { value: 'read-only-api-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: /connect/i }));

    expect(await screen.findByRole('heading', { name: 'Cedar Ember' })).toBeInTheDocument();
    expect(preview.getByText('Robust Porter')).toBeInTheDocument();
    expect(preview.getByText('7.1%')).toBeInTheDocument();
    expect(preview.getByText('3 February 2026')).toBeInTheDocument();
    expect(preview.queryByText('COMPLETED')).not.toBeInTheDocument();
    expect(preview.getByText('Pale Ale Malt 5.65 kg')).toBeInTheDocument();
    expect(preview.queryByText('Pale Ale Malt 5.31 kg')).not.toBeInTheDocument();
    expect(preview.getByText('Wheat Malt 0.5 kg')).toBeInTheDocument();
    expect(preview.getByText('Cascade 20 g')).toBeInTheDocument();
    expect(preview.queryByText('Cascade 15 g')).not.toBeInTheDocument();
    expect(preview.getByLabelText('Recipe ingredients')).toBeInTheDocument();
    expect(preview.getByLabelText('Water chemistry and gravity and yeast')).toBeInTheDocument();
    expect(preview.getByText('SafAle US-05')).toBeInTheDocument();
    expect(preview.getByText('Hoppy')).toBeInTheDocument();
    expect(preview.getByText('110')).toBeInTheDocument();
    expect(preview.getByText('MASH pH 5.14')).toBeInTheDocument();
    expect(preview.getByText('1.066')).toBeInTheDocument();
    expect(preview.getByText('1.014')).toBeInTheDocument();

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        '/api/batches',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ userId: 'user-id', apiKey: 'read-only-api-key' }),
        }),
      );
    });

    fireEvent.change(screen.getByLabelText('Completed batch'), {
      target: { value: 'batch-1' },
    });

    expect(await screen.findByRole('heading', { name: 'Midnight Orchard' })).toBeInTheDocument();
    expect(preview.getByText('Oatmeal Stout')).toBeInTheDocument();
    expect(preview.getByText('6.4%')).toBeInTheDocument();
    expect(preview.getByText('9 January 2026')).toBeInTheDocument();
    expect(preview.getByText('Chocolate Malt 0.3 kg')).toBeInTheDocument();
    expect(preview.getByText('Fuggle 25 g')).toBeInTheDocument();
    expect(preview.getByText('1.0485')).toBeInTheDocument();
    expect(preview.getByText('1.007')).toBeInTheDocument();
    expect(preview.queryByText(/Lactose/)).not.toBeInTheDocument();
    expect(preview.getByText('Grodziskie water')).toBeInTheDocument();
    expect(preview.getByText('LalBrew Belle Saison')).toBeInTheDocument();
    expect(preview.getByText('14')).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test('prefers explicit recipe additions over legacy ingredient amounts', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ credentialsConfigured: false }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        batches: [{
          _id: 'west-fife-ipa',
          name: 'West Fife IPA',
          batchNo: 109,
          status: 'Completed',
          recipe: {
            ingredients: {
              fermentable_additions: [
                { name: 'Pale Ale Golden Promise', type: 'grain', amount: { value: 5.65, unit: 'kg' } },
              ],
              hop_additions: [
                { name: 'Centennial', amount: { value: 50, unit: 'g' } },
              ],
            },
            fermentables: [
              { name: 'Pale Ale Golden Promise', type: 'Grain', amount: 5.31 },
            ],
            hops: [{ name: 'Centennial', amount: 25 }],
            data: {
              mashFermentables: {
                malt1: { name: 'Pale Ale Golden Promise', amount: 5.31 },
              },
            },
          },
        }],
      }),
    });

  try {
    render(<App />);
    fireEvent.change(await screen.findByPlaceholderText('Your Brewfather user ID'), {
      target: { value: 'user-id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Paste your API key'), {
      target: { value: 'read-only-api-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: /connect/i }));

    const preview = within(screen.getByRole('region', { name: 'Your label' }));
    expect(await preview.findByRole('heading', { name: 'West Fife IPA' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'West Fife IPA (#109)' })).toBeInTheDocument();
    expect(preview.getByText('Pale Ale Golden Promise 5.65 kg')).toBeInTheDocument();
    expect(preview.queryByText('Pale Ale Golden Promise 5.31 kg')).not.toBeInTheDocument();
    expect(preview.getByText('Centennial 50 g')).toBeInTheDocument();
    expect(preview.queryByText('Centennial 25 g')).not.toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test('automatically loads batches from server credentials without exposing them', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ credentialsConfigured: true }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        batches: [
          {
            _id: 'env-batch',
            name: 'Batch',
            status: 'Completed',
            bottlingDate: Date.UTC(2026, 3, 5),
            measuredAbv: 5.8,
            recipe: { name: 'Garden Porter', style: { name: 'Porter' } },
          },
        ],
      }),
    });

  try {
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Garden Porter' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Paste your API key')).not.toBeInTheDocument();
    expect(screen.getByText(/Loaded from server configuration/)).toBeInTheDocument();
    expect(screen.getByText(/Brewfather Premium account is required/)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      '/api/batches',
      expect.objectContaining({ body: '{}' }),
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test('keeps appearance controls inline without editable batch values', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ credentialsConfigured: false }),
  });

  try {
    render(<App />);
    await screen.findByPlaceholderText('Your Brewfather user ID');
    expect(screen.queryByText(/MAKE IT YOURS/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Customize your label' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Beer name')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Label appearance and visibility'));
    expect(screen.getByLabelText('Title color')).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Show beer name' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Show malts' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'Show hops' })).toBeEnabled();

    const preview = within(screen.getByRole('region', { name: 'Your label' }));
    expect(preview.getByRole('heading', { name: 'Golden Hour' })).toBeInTheDocument();
    expect(preview.getByText('West Coast Pilsner')).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test('persists appearance settings without saving batch values', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ credentialsConfigured: false }),
  });

  try {
    const firstRender = render(<App />);
    await screen.findByPlaceholderText('Your Brewfather user ID');
    fireEvent.click(screen.getByText('Label appearance and visibility'));
    fireEvent.change(screen.getByLabelText('Title color'), {
      target: { value: '#123456' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show style' }));

    expect(firstRender.container.querySelector('.label-beer-name')).toHaveTextContent('Golden Hour');
    expect(firstRender.container.querySelector('.label-beer-style')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(window.localStorage.getItem('brewlabel-customization-v1')).toContain('#123456');
    });
    expect(window.localStorage.getItem('brewlabel-customization-v1')).not.toContain('Golden Hour');
    firstRender.unmount();

    render(<App />);
    await screen.findByPlaceholderText('Your Brewfather user ID');
    fireEvent.click(screen.getByText('Label appearance and visibility'));
    expect(screen.getByLabelText('Title color')).toHaveValue('#123456');
    expect(screen.getByRole('checkbox', { name: 'Show style' })).not.toBeChecked();
    expect(screen.getByRole('heading', { name: 'Golden Hour' })).toBeInTheDocument();
    expect(window.localStorage.getItem('brewlabel-customization-v1')).not.toContain('apiKey');
  } finally {
    global.fetch = originalFetch;
  }
});

test('wraps and reduces the beer-name size for long names', async () => {
  const originalFetch = global.fetch;
  const longName = 'An Exceptionally Long Seasonal Celebration Ale';
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ credentialsConfigured: false }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        batches: [{
          _id: 'long-name-batch',
          name: longName,
          status: 'Completed',
          recipe: { name: longName },
        }],
      }),
    });

  try {
      render(<App />);
    fireEvent.change(await screen.findByPlaceholderText('Your Brewfather user ID'), {
      target: { value: 'user-id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Paste your API key'), {
      target: { value: 'read-only-api-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: /connect/i }));

    expect(await screen.findByRole('heading', { name: longName })).toHaveClass(
      'label-beer-name-extra-long',
    );
    expect(document.querySelector('.print-sheet .label-beer-name')).toHaveClass(
      'label-beer-name-extra-long',
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test('opens the browser print dialog for a complete label', async () => {
  const originalFetch = global.fetch;
  const print = jest.spyOn(window, 'print').mockImplementation(() => {});
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ credentialsConfigured: false }),
  });

  try {
    render(<App />);
    const printButton = await screen.findByRole('button', { name: /print label/i });

    expect(printButton).toBeEnabled();
    expect(document.querySelectorAll('.print-sheet .label-artwork')).toHaveLength(3);
    expect(screen.getByText(/A4.*3 PER PAGE/)).toBeInTheDocument();
    fireEvent.click(printButton);

    expect(printButton).toBeEnabled();
    fireEvent.click(printButton);

    expect(print).toHaveBeenCalledTimes(2);
  } finally {
    print.mockRestore();
    global.fetch = originalFetch;
  }
});

test('allows printing imported batches with incomplete label details', async () => {
  const originalFetch = global.fetch;
  const print = jest.spyOn(window, 'print').mockImplementation(() => {});
  global.fetch = jest.fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ credentialsConfigured: false }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        batches: [{
          _id: 'incomplete-batch',
          name: 'Batch',
          status: 'Completed',
          recipe: {},
        }],
      }),
    });

  try {
    render(<App />);
    fireEvent.change(await screen.findByPlaceholderText('Your Brewfather user ID'), {
      target: { value: 'user-id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Paste your API key'), {
      target: { value: 'read-only-api-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: /connect/i }));

    const printButton = await screen.findByRole('button', { name: /print label/i });
    const preview = within(screen.getByRole('region', { name: 'Your label' }));
    await preview.findByRole('heading', { name: 'Batch' });
    expect(preview.getByText('Add completion date')).toBeInTheDocument();
    expect(preview.queryByText('Pale Ale')).not.toBeInTheDocument();

    expect(printButton).toBeEnabled();
    fireEvent.click(printButton);

    expect(print).toHaveBeenCalledTimes(1);
  } finally {
    print.mockRestore();
    global.fetch = originalFetch;
  }
});

test('shows OG and FG in the right panel when water chemistry is unavailable', async () => {
  const originalFetch = global.fetch;
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ credentialsConfigured: false }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        batches: [
          {
            _id: 'gravity-batch',
            name: 'Gravity Test',
            status: 'Completed',
            measuredOg: 1.052,
            measuredFg: 1.012,
            recipe: { style: { name: 'Pale Ale' } },
          },
        ],
      }),
    });

  try {
    render(<App />);
    fireEvent.change(await screen.findByPlaceholderText('Your Brewfather user ID'), {
      target: { value: 'user-id' },
    });
    fireEvent.change(screen.getByPlaceholderText('Paste your API key'), {
      target: { value: 'read-only-api-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: /connect/i }));

    const preview = within(screen.getByRole('region', { name: 'Your label' }));
    expect(await preview.findByLabelText('Gravity')).toBeInTheDocument();
    expect(preview.getByText('1.052')).toBeInTheDocument();
    expect(preview.getByText('1.012')).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test('uses an uploaded image at the same size for preview and printed labels', async () => {
  const originalFetch = global.fetch;
  const originalFileReader = global.FileReader;
  const fileReader = {
    readAsDataURL: jest.fn(function readAsDataURL() {
      this.result = 'data:image/png;base64,Y3VzdG9t';
      this.onload();
    }),
  };
  global.FileReader = jest.fn(() => fileReader);
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ credentialsConfigured: false }),
  });

  try {
    const firstRender = render(<App />);
    const previewRegion = within(screen.getByRole('region', { name: 'Your label' }));
    expect(previewRegion.getByText(/2250 × 750 px for sharp printing/)).toBeInTheDocument();
    const uploadInput = await screen.findByLabelText('Upload background image');
    expect(previewRegion.getByLabelText('Upload background image')).toBeInTheDocument();
    expect(previewRegion.getByRole('button', { name: 'Reset label' })).toBeInTheDocument();
    expect(previewRegion.getByRole('button', { name: 'Print label' })).toBeInTheDocument();
    fireEvent.change(uploadInput, {
      target: { files: [new File(['image'], 'custom.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(previewRegion.getByRole('button', { name: 'Original background' })).toBeInTheDocument();
    });

    fireEvent.click(previewRegion.getByRole('button', { name: 'Enlarge label preview' }));
    const enlargedPreview = screen.getByRole('dialog', { name: 'Enlarged label preview' });
    expect(enlargedPreview.querySelector('.label-artwork').style.backgroundImage)
      .toContain('data:image/png;base64,Y3VzdG9t');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Enlarged label preview' })).not.toBeInTheDocument();

    const preview = screen
      .getByRole('region', { name: 'Your label' })
      .querySelector('.label-artwork');
    const printedLabels = document.querySelectorAll('.print-sheet .label-artwork');

    expect(preview.style.backgroundImage).toContain('data:image/png;base64,Y3VzdG9t');
    expect(printedLabels).toHaveLength(3);
    printedLabels.forEach((printedLabel) => {
      expect(printedLabel.style.backgroundImage).toContain('data:image/png;base64,Y3VzdG9t');
    });
    expect(window.localStorage.getItem('brewlabel-customization-v1'))
      .toContain('data:image/png;base64,Y3VzdG9t');

    firstRender.unmount();
    render(<App />);
    const restoredPreview = screen
      .getByRole('region', { name: 'Your label' })
      .querySelector('.label-artwork');
    expect(restoredPreview.style.backgroundImage).toContain('data:image/png;base64,Y3VzdG9t');

    fireEvent.click(screen.getByRole('button', { name: 'Original background' }));
    expect(restoredPreview.style.backgroundImage).toBe('');
  } finally {
    global.fetch = originalFetch;
    global.FileReader = originalFileReader;
  }
});
