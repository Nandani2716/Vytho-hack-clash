import os
import argparse
import pathlib
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers
import tensorflowjs as tfjs

# Data structure expected:
# data/
#   train/
#     contains/  <-- images with visible microplastic
#     safe/      <-- images without microplastic
#   val/
#     contains/
#     safe/
#   (optional) test/


def build_model(img_size=(224, 224), num_classes=2):
    base = keras.applications.MobileNetV2(
        input_shape=(*img_size, 3), include_top=False, weights="imagenet")
    base.trainable = False

    inputs = keras.Input(shape=(*img_size, 3))
    x = keras.applications.mobilenet_v2.preprocess_input(inputs)
    x = base(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.2)(x)
    if num_classes == 1:
        outputs = layers.Dense(1, activation="sigmoid")(x)
    else:
        outputs = layers.Dense(num_classes, activation="softmax")(x)
    model = keras.Model(inputs, outputs)
    return model


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data_dir", default=str(pathlib.Path("data")))
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--img", type=int, default=224)
    parser.add_argument("--export_dir", default=str(pathlib.Path("..") / "models" / "microplastic"))
    args = parser.parse_args()

    data_dir = pathlib.Path(args.data_dir)
    train_dir = data_dir / "train"
    val_dir = data_dir / "val"

    class_names = sorted([d.name for d in (train_dir).iterdir() if d.is_dir()])
    if not class_names:
        raise SystemExit(
            f"No classes found in {train_dir}. Expected subfolders like 'contains' and 'safe'.")

    num_classes = 1 if len(class_names) == 1 else len(class_names)

    train_ds = keras.preprocessing.image_dataset_from_directory(
        train_dir,
        labels="inferred",
        label_mode="binary" if num_classes == 1 else "categorical",
        image_size=(args.img, args.img),
        batch_size=args.batch,
        shuffle=True)

    val_ds = keras.preprocessing.image_dataset_from_directory(
        val_dir,
        labels="inferred",
        label_mode="binary" if num_classes == 1 else "categorical",
        image_size=(args.img, args.img),
        batch_size=args.batch,
        shuffle=False)

    AUTOTUNE = tf.data.AUTOTUNE
    aug = keras.Sequential([
        layers.RandomFlip("horizontal"),
        layers.RandomRotation(0.05),
        layers.RandomZoom(0.1)
    ])

    train_ds = train_ds.map(lambda x, y: (aug(tf.cast(x, tf.float32)), y), num_parallel_calls=AUTOTUNE)
    train_ds = train_ds.prefetch(AUTOTUNE)
    val_ds = val_ds.prefetch(AUTOTUNE)

    model = build_model((args.img, args.img), num_classes=num_classes)
    loss = "binary_crossentropy" if num_classes == 1 else "categorical_crossentropy"
    model.compile(optimizer=keras.optimizers.Adam(1e-3), loss=loss, metrics=["accuracy"])

    model.fit(train_ds, validation_data=val_ds, epochs=args.epochs)

    # Fine-tune last blocks
    base = model.layers[2]  # MobileNetV2
    base.trainable = True
    for layer in base.layers[:-30]:
        layer.trainable = False
    model.compile(optimizer=keras.optimizers.Adam(1e-4), loss=loss, metrics=["accuracy"])
    model.fit(train_ds, validation_data=val_ds, epochs=max(2, args.epochs // 2))

    export_dir = pathlib.Path(args.export_dir)
    export_dir.mkdir(parents=True, exist_ok=True)

    # Save TFJS LayersModel
    tfjs.converters.save_keras_model(model, str(export_dir))
    print(f"Saved TF.js model to {export_dir}/model.json")

    # Save a Keras backup
    model.save(export_dir / "keras_model.keras")
    with open(export_dir / "labels.txt", "w", encoding="utf-8") as f:
        if num_classes == 1:
            f.write("safe,contains\n")
        else:
            f.write(",".join(class_names) + "\n")


if __name__ == "__main__":
    main()
