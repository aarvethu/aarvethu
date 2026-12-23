@flow:STU-PASSPORT-FIX @role:student @ui-verified
Feature: Fix a missing passport item
  As a student I want to see what is missing from my passport and fix it so that my profile is complete.

  Background:
    Given I am signed in as a student and my passport shows a pending badge or "Not provided" value

  Scenario: Student fixes unverified email or mobile
    When I choose "Sign in with Google to verify" under "Email"
    Then the login page opens so I can sign in with Google
    And choosing "Firebase SMS verification pending" opens the "Verify your mobile" page

  Scenario: Student uploads a missing identity document
    When I see "No document uploaded" under "Identity document"
    And I choose that line
    Then the KYC upload on the profile opens
    And after uploading, the passport shows the file name and upload date

  Scenario: Student completes missing profile fields
    When I choose "Edit" and fill a "Not provided" value and save
    Then the passport shows the new value
