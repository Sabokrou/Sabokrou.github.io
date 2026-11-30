# %% Imports and clean digits
# The lecture uses 8 x 8 digits so every model output is visible.
import numpy as np
import matplotlib.pyplot as plt
from sklearn.datasets import load_digits
from threadpoolctl import threadpool_limits

threadpool_limits(limits=2)
clean_digits = load_digits().data.astype(np.float32) / 8 - 1

# %% Create two hidden layers and one output layer
# There are 64 pixels plus one input that encodes the noise level.
training_rng = np.random.default_rng(20)
layer_sizes = [65, 256, 256, 64]
parameters = []
for input_size, output_size in zip(layer_sizes[:-1], layer_sizes[1:]):
    weights = training_rng.standard_normal((input_size, output_size))
    weights = (weights * np.sqrt(1 / input_size)).astype(np.float32)
    bias = np.zeros(output_size, dtype=np.float32)
    parameters.extend([weights, bias])
parameters[-2] *= 0.1
first_moment = [np.zeros_like(p) for p in parameters]
second_moment = [np.zeros_like(p) for p in parameters]

# %% Predict a clean image and obtain its implied noise
# SiLU is a smooth activation. Its derivative is used by the training loop.
def silu(values):
    return values / (1 + np.exp(-np.clip(values, -35, 35)))


def silu_derivative(values):
    probability = 1 / (1 + np.exp(-np.clip(values, -35, 35)))
    return probability * (1 + values * (1 - probability))


def predict_residual(inputs):
    first_values = inputs @ parameters[0] + parameters[1]
    first_hidden = silu(first_values)
    second_values = first_hidden @ parameters[2] + parameters[3]
    second_hidden = silu(second_values)
    prediction = second_hidden @ parameters[4] + parameters[5]
    cache = (inputs, first_values, first_hidden, second_values, second_hidden)
    return prediction, cache


def predict_clean(noisy, sigma):
    sigma = np.asarray(sigma, dtype=np.float32).reshape(-1, 1)
    skip = 0.25 / (sigma * sigma + 0.25)
    output_scale = sigma * 0.5 / np.sqrt(sigma * sigma + 0.25)
    inputs = np.concatenate(
        [noisy / np.sqrt(sigma * sigma + 0.25), np.log(sigma) / 3], axis=1
    )
    residual, _ = predict_residual(inputs)
    return skip * noisy + output_scale * residual

# %% Train using clean digits and fresh Gaussian corruptions
# The main route Colab lets PyTorch calculate gradients. This optional NumPy
# supplement writes out the same chain-rule and Adam operations explicitly.
for step in range(1, 16001):
    clean = clean_digits[training_rng.integers(len(clean_digits), size=256)]
    sigma = np.exp(
        training_rng.uniform(np.log(0.015), np.log(5), size=(len(clean), 1))
    ).astype(np.float32)
    noise = training_rng.standard_normal(clean.shape).astype(np.float32)
    noisy = clean + sigma * noise
    skip = 0.25 / (sigma * sigma + 0.25)
    output_scale = sigma * 0.5 / np.sqrt(sigma * sigma + 0.25)
    inputs = np.concatenate(
        [noisy / np.sqrt(sigma * sigma + 0.25), np.log(sigma) / 3], axis=1
    )
    target_residual = (clean - skip * noisy) / output_scale
    prediction, cache = predict_residual(inputs)
    error = prediction - target_residual
    loss = np.mean(error * error)

    # Backpropagate the squared error through both hidden layers.
    inputs, first_values, first_hidden, second_values, second_hidden = cache
    output_gradient = 2 * error / error.size
    third_weights_gradient = second_hidden.T @ output_gradient
    third_bias_gradient = output_gradient.sum(0)
    second_gradient = (
        output_gradient @ parameters[4].T
    ) * silu_derivative(second_values)
    second_weights_gradient = first_hidden.T @ second_gradient
    second_bias_gradient = second_gradient.sum(0)
    first_gradient = (
        second_gradient @ parameters[2].T
    ) * silu_derivative(first_values)
    first_weights_gradient = inputs.T @ first_gradient
    first_bias_gradient = first_gradient.sum(0)
    gradients = [
        first_weights_gradient, first_bias_gradient,
        second_weights_gradient, second_bias_gradient,
        third_weights_gradient, third_bias_gradient,
    ]

    # Adam keeps moving averages of gradients and squared gradients.
    learning_rate = 0.0002 + 0.0013 * (1 - step / 16000)
    for index, gradient in enumerate(gradients):
        first_moment[index] = 0.9 * first_moment[index] + 0.1 * gradient
        second_moment[index] = 0.999 * second_moment[index] + 0.001 * gradient * gradient
        mean_gradient = first_moment[index] / (1 - 0.9**step)
        mean_square = second_moment[index] / (1 - 0.999**step)
        parameters[index] -= learning_rate * mean_gradient / (np.sqrt(mean_square) + 1e-8)
    if step % 2000 == 0:
        print(f"Update {step:5d}, residual loss {loss:.4f}")

# %% Generate from fresh noise and inspect three model calls
levels = np.r_[np.geomspace(5, 0.025, 32), 0].astype(np.float32)
noisy = (np.random.default_rng(0).standard_normal((1, 64)) * 5).astype(np.float32)
images = [noisy[0].copy()]
predicted_noise = []
for sigma, next_sigma in zip(levels[:-1], levels[1:]):
    clean_estimate = predict_clean(noisy, [sigma])
    guess = (noisy - clean_estimate) / sigma
    noisy = noisy - (sigma - next_sigma) * guess
    predicted_noise.append(guess[0].copy())
    images.append(noisy[0].copy())
images = np.array(images)
predicted_noise = np.array(predicted_noise)

fig, panels = plt.subplots(3, 3, figsize=(8, 8), constrained_layout=True)
for row, call in enumerate([0, 12, 31]):
    panels[row, 0].imshow(images[call].reshape(8, 8), cmap="gray", vmin=-1, vmax=1)
    panels[row, 1].imshow(
        predicted_noise[call].reshape(8, 8), cmap="RdBu_r", vmin=-3, vmax=3
    )
    panels[row, 2].imshow(images[call + 1].reshape(8, 8), cmap="gray", vmin=-1, vmax=1)
    panels[row, 0].set_ylabel(f"Call {call + 1}\nσ = {levels[call]:.3f}")
    for axis in panels[row]:
        axis.set(xticks=[], yticks=[])
for axis, title in zip(panels[0], ["Current image", "Predicted noise", "Next image"]):
    axis.set_title(title)
plt.show()
print("Calls 1, 13 and 32 from the same generation, starting seed 0.")
