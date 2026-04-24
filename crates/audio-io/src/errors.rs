use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum AudioIoError {
    #[error("audio path cannot be empty")]
    MissingPath,
    #[error("audio target sample rate must be greater than zero")]
    InvalidTargetSampleRate,
    #[error("audio file extension is not supported: {0}")]
    UnsupportedExtension(String),
    #[error("audio file does not exist: {0}")]
    MissingFile(PathBuf),
    #[error("audio path is not a regular file: {0}")]
    NotAFile(PathBuf),
    #[error("audio file is empty: {0}")]
    EmptyFile(PathBuf),
    #[error("audio file access was denied while trying to {operation}: {path}")]
    AccessDenied {
        path: PathBuf,
        operation: &'static str,
    },
    #[error("failed to read audio file metadata '{path}': {message}")]
    Metadata { path: PathBuf, message: String },
    #[error("failed to open audio file '{path}': {message}")]
    OpenFile { path: PathBuf, message: String },
    #[error("failed to probe audio format: {0}")]
    Probe(String),
    #[error("failed to decode audio stream: {0}")]
    Decode(String),
    #[error("audio file does not contain a supported audio track: {0}")]
    MissingTrack(PathBuf),
    #[error("audio metadata is missing sample rate: {0}")]
    MissingSampleRate(PathBuf),
    #[error("audio metadata is missing channel count: {0}")]
    MissingChannels(PathBuf),
    #[error("audio metadata is missing frame count: {0}")]
    MissingFrameCount(PathBuf),
    #[error("audio stream did not yield any decoded frames: {0}")]
    EmptyDecodedStream(PathBuf),
    #[error("prepared audio buffer cannot be empty")]
    EmptyPreparedBuffer,
    #[error("crossfade cannot exceed file length")]
    CrossfadeTooLong,
}
