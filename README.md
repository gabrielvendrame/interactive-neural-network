# Interactive Neural Network

Small neural networks written from scratch in plain JavaScript, built to be watched while they learn: neurons light up, weights change, and the error travels backwards through the layers.

No frameworks and no dependencies. Backpropagation is written by hand in [`core/network.js`](core/network.js) and [`core/layers.js`](core/layers.js), convolutions included.

The interface and the code comments are in Italian.

![A spiral dataset separated by a network with two hidden layers](docs/points.png)

## Getting started

You need Node.js (developed with version 22).

```bash
npm start
```

Then open http://127.0.0.1:5173.

The two digit exercises also need the MNIST dataset (about 12 MB). This downloads it from [Google's public mirror](https://storage.googleapis.com/cvdf-datasets/mnist/) and checks the files:

```bash
npm run data
```

## Two ways to watch

The first five exercises share these modes. The cars work differently: see [Learning without answers](#learning-without-answers).

**Microscope** (*Microscopio*) processes one example at a time, phase by phase: the input enters, activations move forward, the loss is computed, the error flows back, and each weight goes from its old value to the new one.

![One training example, with the error flowing back through the network](docs/microscope.png)

**Training** (*Addestramento*) runs from one step per second up to as fast as the browser allows, while the result and the loss curve update live.

In both modes you can:

- click a neuron to see its full calculation and what it responds to;
- choose what the network evaluates: click a point or a pixel, or draw a digit or a shape;
- change layers, neurons, activation function, learning rate and batch size.

## Exercises

| Exercise | What the network learns | Status |
|---|---|---|
| 2D points | Separate two classes: clouds, circles, XOR, spirals | Ready |
| Redraw an image | Predict a pixel's colour from its coordinates | Ready |
| Handwritten digits | Recognise a digit you draw | Ready |
| Lines on shapes | Find the corners of a shape and trace its sides | Ready |
| Convolutional network | Recognise digits with small filters that slide over the image | Ready |
| Cars on a track | Drive a 2D circuit, with no right answers to learn from | Ready |

![Cars driven by neural networks on a circuit, with the network of the leading car](docs/circuit.png)

![A convolutional network reading a hand-drawn digit, with the feature map of every filter](docs/convolution.png)

![A digit drawn by hand and recognised by the network](docs/digits.png)

![A hand-drawn triangle with the sides traced by the network](docs/lines.png)

![A smiley face redrawn by the network from pixel coordinates](docs/image.png)

You can also load your own image in the second exercise. It is cropped and resized in the browser and never uploaded.

### How the networks learn

The first five exercises use supervised learning: each example comes with the right answer. The network makes a guess, the loss measures how wrong it is, backpropagation works out how much each weight contributed, and mini-batch gradient descent nudges the weights to reduce the error. Only the network, the data and the loss change between exercises.

### Learning without answers

Nobody can say how far a car should steer at each instant, so the last exercise uses neuroevolution instead of backpropagation. Fifty cars start with random networks that read five distance sensors and the speed, then control the steering and the pedal. The score is the distance covered. The five best networks survive, the others become copies of them with slightly changed weights, and the next generation starts.

### Things to try

- **XOR with no hidden layers.** It cannot work: a single layer only draws a straight line.
- **Spirals with 4 and 3 neurons, then with 8 and 8.** The first network is too small, however long you wait. For the second, use a learning rate of 0.03.
- **The checkerboard** (*Scacchi*) **with 0 waves, then with 2.** With `x` and `y` alone the default network gets stuck. Adding sines and cosines of the coordinates lets it see fine detail.
- **Digits with only 500 images.** The network memorises them all and scores 100% on those, but only about 83% on new ones. This is overfitting.
- **The same digits, with filters.** In one 20-second run, the convolutional network reached 97.5% on the test images with 2,802 parameters. The digits network reached 96.5% with 25,450. With only 500 images the gap grew: 89% against 84%.
- **Click a point on a feature map** in the convolutional exercise to see the window it looks at. In the microscope you can watch the filters slide.
- **Shapes with half the pixels erased** (*Pixel cancellati*). The network still places the corners, about 2 pixels off on average.
- **Draw your own circuit** (*Il tuo*) once the cars can drive. In the first race they rely only on what they learned elsewhere.
- **Train on different tracks before drawing yours.** On 40 random circuits never seen before, after 30 generations, the best car completed a lap on 93% of them if raised on the hairpins (*Tornanti*), 50% on the mixed track (*Misto*) and 0% on the oval (*Ovale*). Averages of five runs.
- **Set the mutation to 0**, or very high. Without mutations nothing improves. At 1.5 the best cars still learn, because they survive unchanged, but the average distance is about half as long as at 0.3.
- **Find a mistake** (*Trova un errore*), in the digit and shapes exercises, shows a test image the network gets wrong.

## Tests

```bash
npm test
```

The tests compare the gradients from `backward()` with numerical ones, for every activation and loss function, and check that the networks actually learn and the cars complete a lap. The MNIST test is skipped if the dataset is missing.

## Project structure

```text
core/        network, layers, activations, sampling, step-by-step training, evolution
viz/         network graphs, neuron details, loss chart, shared page
exercises/   data and view of each exercise
tests/       gradient checks and learning tests
scripts/     dataset download
server.js    local development server
```

### Adding an exercise

Each supervised exercise calls `runLab()` from [`viz/lab.js`](viz/lab.js), which handles the network, controls, graph and training loop. The exercise provides:

| Property | Purpose |
|---|---|
| `title`, `subtitle`, `texts` | Page text and explanations |
| `loss`, `defaults`, `limits`, `series` | Loss function (`bce`, `mse` or `ce`), starting settings, slider limits, chart lines |
| `convolutional` | Optional: the hidden layers become blocks of filters followed by pooling |
| `graphHeight`, `measureEvery` | Optional: graph height in pixels, minimum milliseconds between measurements |
| `dataControls`, `view` | HTML for its own controls and result panel |
| `setup({ reload, pick })` | Connects those controls |
| `load()` | Returns the samples, the input and output names, and the first input to show |
| `encode(probe)` | Turns the chosen point, pixel or drawing into network inputs |
| `measure(viewer)` | Returns the loss and the statistics to show |
| `draw(state)` | Draws the result panel |
