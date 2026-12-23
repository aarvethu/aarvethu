@flow:STU-PASSPORT-EDIT @role:student @ui-verified
Feature: Edit profile from the passport
  As a student I want to jump from my passport to edit my details so that I can fix anything out of date.

  Background:
    Given I am signed in as a student and I open the "Admission Passport" page

  Scenario: Student edits identity details
    When I choose "Edit" in the "Identity" card
    Then the "My Profile" page opens on the Personal Information tab
    And I can change and save my details there

  Scenario: Student fixes a pending verification from the passport
    When I choose the pending "Identity document" line
    Then the "My Profile" page opens on the KYC Documents tab
    And I can upload my document

  Scenario: Student returns to the passport
    When I go back to the passport after saving
    Then the passport shows my updated details
