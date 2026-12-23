@flow:ADM-GUIDEVERIFY-VIEW @role:admin @ui-verified
Feature: View the guide verification queue
  As a Super Admin I want to see guides waiting for verification so that I can review their KYC documents.

  Background:
    Given I am signed in as a Super Admin and I open the "Guide Verification" tab of the Admin console

  Scenario: Admin sees the queue
    Then I see "Select a guide" with the guides waiting for a decision
    And each guide shows its name and whether it has an agreement or KYC on file

  Scenario: Admin opens a guide
    When I choose a guide from the list
    Then I see their KYC documents and verdicts
    And I see their GPS location or "No GPS captured."
    And I see "no agreement" or "no KYC" marked where missing

  Scenario: The queue cannot load
    Given the guide list fails to load
    Then I see "Could not load guide verifications."

  Scenario: A guide cannot load
    Given a guide's details fail to load
    Then I see "Could not load this guide."
